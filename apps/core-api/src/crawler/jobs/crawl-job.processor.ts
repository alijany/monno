import { MikroORM, CreateRequestContext } from '@mikro-orm/core';
import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import {
  CRAWL_JOBS_QUEUE,
  CRAWL_LEASE_RENEW_MS,
  CrawlJobFailureReason,
  CrawlJobStatus,
  CrawlTargetStatus,
} from '../crawler.constants';
import { CrawlGateRegistry } from '../gate/crawl-gate.registry';
import { CrawlerProviderRegistry } from '../providers/crawler-provider.registry';
import { CrawlResultSinkRegistry } from '../sink/crawl-sink.registry';
import { CrawlSessionService } from '../sessions/crawl-session.service';
import { CrawlCoverageService } from '../scheduling/crawl-coverage.service';
import { CrawlTargetEntity } from '../targets/crawl-target.entity';
import { CrawlTargetService } from '../targets/crawl-target.service';
import { S3StorageService } from '../../storage/s3-storage.service';
import { CrawlDebugRecorder } from './crawl-debug.recorder';
import { CrawlJobStats } from './crawl-job.entity';
import {
  CrawlJobPayload,
  CrawlJobService,
  crawlFailureMessage,
} from './crawl-job.service';

/**
 * Bull worker that runs a crawl job end-to-end:
 *   start (take the lease) -> crawl() -> [lock, sink.consume(), complete] in
 *   one transaction -> post-commit work.
 *
 * The engine is domain-agnostic: it never touches domain entities. The provider
 * yields raw items; the target's {@link CrawlResultSink} (registered by a domain
 * module) normalizes and persists them.
 *
 * Uses {@link CreateRequestContext} so the MikroORM identity map is scoped per
 * job (Bull runs outside the HTTP request lifecycle); the sink runs inside that
 * same context.
 *
 * Ownership (docs/engine/e1-extraction-engine.md §Scheduled-run ownership and
 * recovery): a delivery only runs a crawl it could move from unstarted to
 * running, renews that lease while it works, and stops when the lease is lost
 * or the deadline passes. The sink commits in the same transaction as the
 * run's completion, behind a lock that re-checks the lease, so a worker that
 * lost the run cannot write, and a delivery that arrives after the commit finds
 * a completed run rather than a second absence observation to make.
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
    private readonly s3: S3StorageService,
    private readonly coverage: CrawlCoverageService,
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
    if (
      crawlJob.status !== CrawlJobStatus.PENDING &&
      crawlJob.status !== CrawlJobStatus.QUEUED
    ) {
      // A second delivery of a run another worker started, finished or that
      // was canceled. Recovery, not this delivery, decides what became of it.
      this.logger.log(
        `Crawl job ${jobId} is ${crawlJob.status}; this delivery does nothing.`,
      );
      return;
    }

    // Asked again here, not only at enqueue: a job can sit in the queue while
    // the domain stops the target under it (an agency suspended, an address
    // rejected), and the run that matters is the one about to open a browser.
    // Canceled rather than failed — nothing was attempted, and a stop is not an
    // error the operator should be chasing.
    const blocked = await this.gates.blockReason(crawlJob.target);
    if (blocked) {
      await this.jobService.cancelUnstarted(jobId, blocked.message);
      this.logger.warn(`Crawl job ${jobId} blocked: ${blocked.message}`);
      return;
    }

    const lease = await this.jobService.start(jobId);
    if (!lease) {
      this.logger.log(`Crawl job ${jobId} was taken or canceled; skipping.`);
      return;
    }

    const target = crawlJob.target;
    await this.targetService.setStatus(target.id, CrawlTargetStatus.RUNNING);

    let stats: CrawlJobStats = { found: 0, created: 0, updated: 0, skipped: 0 };
    // Providers that support structured health reporting (the recipe
    // executor always does) hand their report in via the context port.
    let health: CrawlJobStats['health'];

    // Debug mode (set via job params): record step-by-step breadcrumbs +
    // screenshots so a run can be inspected from the dashboard. The recorder
    // uploads screenshots to object storage and never throws.
    const debug = !!crawlJob.params?.debug;
    const recorder = debug
      ? new CrawlDebugRecorder(this.s3, crawlJob.id, this.logger)
      : undefined;

    const { token } = lease;
    const ownership = new RunOwnership(
      (now) => this.jobService.renew(jobId, token, now),
      lease.deadlineAt,
      this.logger,
      jobId,
    );

    try {
      // Resolved inside the run: a target with no registered provider fails
      // as an error now, rather than holding a lease until it is reaped.
      const provider = this.registry.get(target.siteKey);
      const sink = this.sinks.get(target.siteKey);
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
        signal: ownership.signal,
      });
      // A provider that ignores the signal still must not reach the sink.
      ownership.signal.throwIfAborted();
      ownership.stop();

      // Deadlines are frozen now, under the schedule in effect for this run:
      // a later schedule edit must not make this evidence look fresher.
      const observedAt = new Date();
      const [freshUntil, coverageDueAt] = await Promise.all([
        this.coverage.deadlineFor(target.id, observedAt),
        this.coverage.deadlineFor(target.id, lease.startedAt),
      ]);

      const afterCommit: (() => Promise<void>)[] = [];
      const committed = await this.orm.em.transactional(async (tx) => {
        const owned = await this.jobService.lockOwned(tx, jobId, token);
        if (!owned) return undefined;

        // The report goes to the sink before it is persisted: a sink that
        // reconciles what it *didn't* receive needs to know whether this run
        // actually saw the whole source.
        const { fieldHealth, ...result } = await sink.consume(items, {
          target,
          job: owned,
          health,
          afterCommit: (work) => afterCommit.push(work),
          observedAt,
          freshUntil,
        });
        stats = { found: items.length, ...result };
        // Fold the sink's own per-field stats (DB-backed work the executor
        // can't do) into the run's health report, so both kinds of field
        // health live in one place for drift detection.
        if (health && fieldHealth) {
          health.fields = { ...health.fields, ...fieldHealth };
        }
        stats.health = health;

        // Only an explicitly complete traversal is evidence that the whole
        // source was read; anchored on the run's start, the oldest page it
        // can vouch for.
        if (health?.traversal?.complete) {
          await tx.nativeUpdate(
            CrawlTargetEntity,
            { id: target.id },
            {
              coverageVerifiedAt: lease.startedAt,
              coverageDueAt: coverageDueAt ?? null,
            },
          );
        }

        // The completion receipt, in the sink's transaction: committed
        // together, or neither.
        owned.status = CrawlJobStatus.COMPLETED;
        owned.stats = stats;
        if (recorder) owned.debug = recorder.getSteps();
        owned.finishedAt = new Date();
        owned.leaseToken = undefined;
        owned.leaseExpiresAt = undefined;
        return owned;
      });
      if (!committed) {
        this.logger.warn(
          `Crawl job ${jobId} lost ownership before committing; nothing was written.`,
        );
        return;
      }

      for (const work of afterCommit) {
        await work().catch((err: Error) =>
          this.logger.warn(
            `Crawl job ${jobId} post-commit work failed: ${err.message}`,
          ),
        );
      }
      await this.targetService.setStatus(target.id, CrawlTargetStatus.READY);
      await this.targetService.markCrawled(target.id);

      this.logger.log(`Crawl job ${jobId} completed: ${JSON.stringify(stats)}`);
    } catch (err: any) {
      ownership.stop();
      if (ownership.lost === CrawlJobFailureReason.INTERRUPTED) {
        // Canceled or reaped: whoever took the run already recorded why.
        this.logger.warn(
          `Crawl job ${jobId} stopped after losing ownership; nothing was written.`,
        );
        return;
      }
      const reason = ownership.lost ?? CrawlJobFailureReason.ERROR;
      const message =
        reason === CrawlJobFailureReason.TIMED_OUT
          ? crawlFailureMessage(reason)
          : err?.message ?? String(err);
      stats.health = health;
      const recorded = await this.jobService.failOwned(jobId, token, {
        reason,
        error: message,
        stats,
        debug: recorder?.getSteps(),
      });
      if (!recorded) {
        this.logger.warn(
          `Crawl job ${jobId} failed after losing ownership: ${message}`,
        );
        return;
      }
      await this.targetService.setStatus(
        target.id,
        CrawlTargetStatus.ERROR,
        message,
      );
      this.logger.error(`Crawl job ${jobId} failed: ${message}`);
    }
  }
}

/**
 * One worker's hold on one run: renews the lease every
 * {@link CRAWL_LEASE_RENEW_MS} and aborts {@link signal} when renewal is
 * refused or the deadline arrives. The deadline is a local timer as well as
 * a database condition, so a hung provider is stopped here rather than only
 * fenced at commit.
 */
export class RunOwnership {
  private readonly controller = new AbortController();
  private readonly renewal: NodeJS.Timeout;
  private readonly deadline: NodeJS.Timeout;
  /** Why the run was taken from this worker, once it was. */
  lost?: CrawlJobFailureReason;

  constructor(
    private readonly renew: (now: Date) => Promise<boolean>,
    private readonly deadlineAt: Date,
    private readonly logger: Logger,
    private readonly jobId: number,
  ) {
    this.renewal = setInterval(
      () => void this.renewOnce(),
      CRAWL_LEASE_RENEW_MS,
    );
    this.deadline = setTimeout(
      () => this.abort(CrawlJobFailureReason.TIMED_OUT),
      Math.max(0, deadlineAt.getTime() - Date.now()),
    );
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  stop(): void {
    clearInterval(this.renewal);
    clearTimeout(this.deadline);
  }

  private async renewOnce(): Promise<void> {
    try {
      const now = new Date();
      if (!(await this.renew(now))) {
        // Refused at the deadline is the deadline, whichever timer fired first.
        this.abort(
          now >= this.deadlineAt
            ? CrawlJobFailureReason.TIMED_OUT
            : CrawlJobFailureReason.INTERRUPTED,
        );
      }
    } catch (err) {
      // A failed renewal is not a lost lease yet; the next tick tries again,
      // and a lease that lapses meanwhile is refused at the next one.
      this.logger.warn(
        `Crawl job ${this.jobId} lease renewal failed: ${
          (err as Error).message
        }`,
      );
    }
  }

  private abort(reason: CrawlJobFailureReason): void {
    if (this.lost) return;
    this.lost = reason;
    this.stop();
    this.controller.abort(new Error(`Crawl job ${this.jobId} ${reason}`));
  }
}
