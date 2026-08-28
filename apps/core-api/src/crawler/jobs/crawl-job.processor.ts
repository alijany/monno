import { MikroORM, CreateRequestContext } from '@mikro-orm/core';
import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import {
  CRAWL_JOBS_QUEUE,
  CrawlJobStatus,
  CrawlTargetStatus,
} from '../crawler.constants';
import { ResourceMetricsService } from '../metrics/resource-metrics.service';
import { CrawlGateRegistry } from '../gate/crawl-gate.registry';
import { CrawlerProviderRegistry } from '../providers/crawler-provider.registry';
import { CrawlResultSinkRegistry } from '../sink/crawl-sink.registry';
import { CrawlSessionService } from '../sessions/crawl-session.service';
import { CrawlTargetService } from '../targets/crawl-target.service';
import { S3StorageService } from '../../storage/s3-storage.service';
import { CrawlDebugRecorder } from './crawl-debug.recorder';
import { CrawlJobStats } from './crawl-job.entity';
import { CrawlJobPayload, CrawlJobService } from './crawl-job.service';

/**
 * Bull worker that runs a crawl job end-to-end:
 *   resolve provider + sink -> crawl() -> sink.consume() -> update stats.
 *
 * The engine is domain-agnostic: it never touches domain entities. The provider
 * yields raw items; the target's {@link CrawlResultSink} (registered by a domain
 * module) normalizes and persists them.
 *
 * Uses {@link CreateRequestContext} so the MikroORM identity map is scoped per
 * job (Bull runs outside the HTTP request lifecycle); the sink runs inside that
 * same context.
 */
@Processor(CRAWL_JOBS_QUEUE)
export class CrawlJobProcessor {
  private readonly logger = new Logger(CrawlJobProcessor.name);

  constructor(
    // Required by @CreateRequestContext to create the EM fork.
    private readonly orm: MikroORM,
    private readonly jobService: CrawlJobService,
    private readonly targetService: CrawlTargetService,
    private readonly sessionService: CrawlSessionService,
    private readonly registry: CrawlerProviderRegistry,
    private readonly sinks: CrawlResultSinkRegistry,
    private readonly gates: CrawlGateRegistry,
    private readonly metrics: ResourceMetricsService,
    private readonly s3: S3StorageService,
  ) {}

  @Process()
  @CreateRequestContext()
  async handle(job: Job<CrawlJobPayload>): Promise<void> {
    const { jobId } = job.data;
    const crawlJob = await this.jobService.findOne(
      { id: jobId },
      { populate: ['target'] as never },
    );
    if (!crawlJob) {
      this.logger.warn(`Crawl job ${jobId} not found; skipping.`);
      return;
    }
    if (crawlJob.status === CrawlJobStatus.CANCELED) {
      this.logger.log(`Crawl job ${jobId} was canceled; skipping.`);
      return;
    }

    // Asked again here, not only at enqueue: a job can sit in the queue while
    // the domain stops the target under it (an agency suspended, an address
    // rejected), and the run that matters is the one about to open a browser.
    // Canceled rather than failed — nothing was attempted, and a stop is not an
    // error the operator should be chasing.
    const blocked = await this.gates.blockReason(crawlJob.target);
    if (blocked) {
      crawlJob.status = CrawlJobStatus.CANCELED;
      crawlJob.error = blocked.message;
      crawlJob.finishedAt = new Date();
      await this.jobService.persistAndFlush(crawlJob);
      this.logger.warn(`Crawl job ${jobId} blocked: ${blocked.message}`);
      return;
    }

    const target = crawlJob.target;
    const provider = this.registry.get(target.siteKey);
    const sink = this.sinks.get(target.siteKey);

    crawlJob.status = CrawlJobStatus.RUNNING;
    crawlJob.startedAt = new Date();
    await this.jobService.persistAndFlush(crawlJob);
    await this.targetService.setStatus(target.id, CrawlTargetStatus.RUNNING);

    let stats: CrawlJobStats = { found: 0, created: 0, updated: 0, skipped: 0 };
    // Providers that support structured health reporting (the recipe
    // executor always does) hand their report in via the context port.
    let health: CrawlJobStats['health'];

    // Open a resource-accounting window so this run's measured CPU/RAM/throughput
    // is persisted onto the job (the per-crawl half of the capacity model).
    const accounting = this.metrics.beginJob();

    // Debug mode (set via job params): record step-by-step breadcrumbs +
    // screenshots so a run can be inspected from the dashboard. The recorder
    // uploads screenshots to object storage and never throws.
    const debug = !!crawlJob.params?.debug;
    const recorder = debug
      ? new CrawlDebugRecorder(this.s3, crawlJob.id, this.logger)
      : undefined;

    try {
      const session = await this.sessionService.getOrCreate(target.id);

      const items = await provider.crawl({
        targetId: target.id,
        jobId: crawlJob.id,
        baseUrl: target.baseUrl + (target.startPath ?? ''),
        params: crawlJob.params,
        session: session.sessionData,
        // Lets a provider keep its session durable across runs (e.g. warm-up
        // cookies/tokens) without touching the DB itself.
        saveSession: (data, opts) =>
          this.sessionService
            .saveSession(target.id, data, opts)
            .then(() => undefined),
        debug,
        recordStep: recorder ? (step) => recorder.record(step) : undefined,
        reportHealth: (report) => {
          health = report;
        },
      });

      // Take a fresh sample so peak tabs/memory reflect the just-finished crawl.
      await this.metrics.sampleOnce().catch(() => undefined);
      this.metrics.observePeaks(accounting);

      // The report goes to the sink before it is persisted: a sink that
      // reconciles what it *didn't* receive needs to know whether this run
      // actually saw the whole source.
      const { fieldHealth, ...result } = await sink.consume(items, {
        target,
        job: crawlJob,
        health,
      });
      stats = { found: items.length, ...result };
      stats.resource = this.metrics.endJob(accounting, items.length);
      // Fold the sink's own per-field stats (DB-backed work the executor can't
      // do) into the run's health report, so both kinds of field health live
      // in one place for drift detection.
      if (health && fieldHealth) {
        health.fields = { ...health.fields, ...fieldHealth };
      }
      stats.health = health;

      crawlJob.status = CrawlJobStatus.COMPLETED;
      crawlJob.stats = stats;
      if (recorder) crawlJob.debug = recorder.getSteps();
      crawlJob.finishedAt = new Date();
      await this.jobService.persistAndFlush(crawlJob);

      await this.targetService.setStatus(target.id, CrawlTargetStatus.READY);
      await this.targetService.markCrawled(target.id);

      this.logger.log(`Crawl job ${jobId} completed: ${JSON.stringify(stats)}`);
    } catch (err: any) {
      const message = err?.message ?? String(err);
      crawlJob.status = CrawlJobStatus.FAILED;
      crawlJob.error = message;
      this.metrics.observePeaks(accounting);
      stats.resource = this.metrics.endJob(accounting, stats.found ?? 0);
      stats.health = health;
      crawlJob.stats = stats;
      if (recorder) crawlJob.debug = recorder.getSteps();
      crawlJob.finishedAt = new Date();
      await this.jobService.persistAndFlush(crawlJob);
      await this.targetService.setStatus(
        target.id,
        CrawlTargetStatus.ERROR,
        message,
      );
      this.logger.error(`Crawl job ${jobId} failed: ${message}`);
    }
  }
}
