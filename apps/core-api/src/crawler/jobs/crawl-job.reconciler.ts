import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CrawlTargetStatus } from '../crawler.constants';
import { CrawlTargetService } from '../targets/crawl-target.service';
import {
  CrawlJobService,
  DispatchReconciliation,
  ReapedRun,
  crawlFailureMessage,
} from './crawl-job.service';

export interface CrawlReconciliation extends DispatchReconciliation {
  reaped: ReapedRun[];
}

/**
 * Brings durable run state and the queue back into agreement, at bootstrap
 * and every minute (docs/engine/e1-extraction-engine.md §Scheduled-run
 * ownership and recovery).
 *
 * Two independent questions, answered from different evidence on purpose:
 * whether a *running* run's worker is gone is read from its lease in the
 * database; whether an *unstarted* run still has a queue entry is read from
 * the queue. A queue that cannot be reached therefore delays dispatch repair
 * but never makes a live worker look dead.
 *
 * Nothing here re-runs a crawl that started. Interrupted work is recorded as
 * such; starting again is the operator's call.
 */
@Injectable()
export class CrawlJobReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(CrawlJobReconciler.name);

  constructor(
    // Required by @CreateRequestContext: bootstrap and cron run outside HTTP.
    private readonly orm: MikroORM,
    private readonly jobs: CrawlJobService,
    private readonly targets: CrawlTargetService,
  ) {}

  @CreateRequestContext()
  async onApplicationBootstrap(): Promise<void> {
    await this.reconcile();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  @CreateRequestContext()
  async tick(): Promise<void> {
    await this.reconcile();
  }

  async reconcile(now = new Date()): Promise<CrawlReconciliation> {
    const reaped = await this.jobs.reapAbandoned(now);
    for (const run of reaped) {
      // The target was marked running when this run started; nothing else
      // will ever clear that now.
      await this.targets
        .setStatus(
          run.targetId,
          CrawlTargetStatus.ERROR,
          crawlFailureMessage(run.reason),
        )
        .catch(() => undefined);
      this.logger.warn(`Crawl job ${run.jobId} finalized as ${run.reason}.`);
    }

    const dispatch = await this.jobs.reconcileDispatch(now);
    if (dispatch.redispatched.length) {
      this.logger.warn(
        `Re-dispatched crawl job(s) ${dispatch.redispatched.join(', ')}.`,
      );
    }
    if (dispatch.exhausted.length) {
      this.logger.error(
        `Crawl job(s) ${dispatch.exhausted.join(
          ', ',
        )} never reached the queue.`,
      );
    }
    return { reaped, ...dispatch };
  }
}
