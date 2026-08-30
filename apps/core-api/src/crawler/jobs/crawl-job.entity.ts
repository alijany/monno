import { Entity, Enum, ManyToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CrawlJobStatus } from '../crawler.constants';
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
 */
@Entity()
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

  @Property({ type: 'timestamp', nullable: true })
  startedAt?: Date;

  @Property({ type: 'timestamp', nullable: true })
  finishedAt?: Date;
}
