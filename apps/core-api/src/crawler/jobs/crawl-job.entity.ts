import { Entity, Enum, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CrawlJobFailureReason, CrawlJobStatus } from '../crawler.constants';
import { CrawlTargetEntity } from '../targets/crawl-target.entity';
import { CrawlRunHealthReport } from './crawl-health.types';

/** Stats accumulated while a job runs. */
export interface CrawlJobStats {
  found?: number;
  created?: number;
  updated?: number;
  /** Legacy total: `unchanged` + `rejected` (see `CrawlSinkResult`). */
  skipped?: number;
  unchanged?: number;
  rejected?: number;
  /** What the run did to records it never received (see `CrawlSinkResult`). */
  candidateRemoved?: number;
  removed?: number;
  reactivated?: number;
  /**
   * True when the sink recorded per-record change history for this run (see
   * `CrawlSinkResult.changesRecorded`). Absent on every run that predates
   * that recording, which is what keeps "changed nothing" and "was never
   * recorded" two different answers.
   */
  changesRecorded?: boolean;
  /**
   * Structured run health (per-field fill rates, typed failures) — the
   * crawler→AI drift/repair contract. Populated by providers that support
   * it (the recipe executor always does).
   */
  health?: CrawlRunHealthReport;
}

/**
 * One persisted debug breadcrumb for a job (only populated when the job was
 * run in debug mode). Screenshots are uploaded to object storage; only their
 * public URL is kept here so the row stays small.
 */
export interface CrawlDebugStep {
  name: string;
  /** ISO timestamp. */
  at: string;
  info?: string;
  url?: string;
  level?: 'info' | 'warn' | 'error';
  /** Public URL of the uploaded screenshot, if one was captured. */
  screenshotUrl?: string;
}

/**
 * A single crawl run against a target. Created in PENDING, enqueued to Bull,
 * then progressed by the processor through RUNNING -> COMPLETED/FAILED.
 *
 * The row is also the run's claim: the partial unique index admits one live
 * (pending, queued or running) row per target, so every enqueue path — cron,
 * run-now, setup — races on the same constraint rather than on a check.
 * A schedule occurrence is unique the same way.
 */
@Entity()
@Unique({
  name: 'crawl_job_entity_live_target_unique',
  expression:
    'create unique index "crawl_job_entity_live_target_unique" on "crawl_job_entity" ("target_id") where "status" in (\'pending\', \'queued\', \'running\')',
})
@Unique({ properties: ['scheduleId', 'scheduledFor'] })
export class CrawlJobEntity extends BaseEntity {
  // Owned by the target: a run history with no target to read it against is
  // nothing, so the rows go with it instead of blocking its deletion.
  @ManyToOne(() => CrawlTargetEntity, { deleteRule: 'cascade' })
  target: CrawlTargetEntity;

  @Enum({ items: () => CrawlJobStatus, default: CrawlJobStatus.PENDING })
  status: CrawlJobStatus = CrawlJobStatus.PENDING;

  /** Provider-specific run params (queries, filters, pagination, debug, ...). */
  @Property({ type: 'json', nullable: true })
  params?: Record<string, any>;

  @Property({ type: 'json', nullable: true })
  stats?: CrawlJobStats;

  /** Step-by-step debug trace (info + screenshot URLs). Set only in debug mode. */
  @Property({ type: 'json', nullable: true })
  debug?: CrawlDebugStep[];

  @Property({ type: 'text', nullable: true })
  error?: string;

  /** Set on FAILED by the engine's lifecycle; see {@link CrawlJobFailureReason}. */
  @Enum({ items: () => CrawlJobFailureReason, nullable: true })
  failureReason?: CrawlJobFailureReason;

  /** The schedule occurrence this run serves; null for run-now and setup. */
  @Property({ nullable: true })
  scheduleId?: number;

  /** That occurrence's intended UTC due instant. */
  @Property({ type: 'timestamp', nullable: true })
  scheduledFor?: Date;

  /** Queue hand-offs attempted, capped at `CRAWL_DISPATCH_MAX_ATTEMPTS`. */
  @Property({ default: 0 })
  dispatchAttempts: number = 0;

  @Property({ type: 'timestamp', nullable: true })
  lastDispatchAt?: Date;

  /**
   * The running worker's ownership fence. Only the holder of this token may
   * renew, finish or commit the run; clearing it (cancel, reap) is what stops a
   * worker that is still alive somewhere from writing afterwards.
   */
  @Property({ nullable: true, hidden: true })
  leaseToken?: string;

  @Property({ type: 'timestamp', nullable: true })
  leaseExpiresAt?: Date;

  /** Absolute execution bound, set when the run starts. */
  @Property({ type: 'timestamp', nullable: true })
  deadlineAt?: Date;

  @Property({ type: 'timestamp', nullable: true })
  startedAt?: Date;

  @Property({ type: 'timestamp', nullable: true })
  finishedAt?: Date;
}
