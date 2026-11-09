import { RawCrawlItem } from '../providers/crawler-provider.interface';
import {
  CrawlFieldHealth,
  CrawlRunHealthReport,
} from '../jobs/crawl-health.types';
import { CrawlJobEntity } from '../jobs/crawl-job.entity';
import { CrawlTargetEntity } from '../targets/crawl-target.entity';

/** Context for a sink run: the target and the job that produced the items. */
export interface CrawlSinkContext {
  target: CrawlTargetEntity;
  job: CrawlJobEntity;
  /**
   * The provider's health report for this run, when it produced one — handed
   * over *before* it is persisted onto the job, because a sink that reconciles
   * absences needs `health.traversal.complete` while it is still deciding.
   * Absent means unknown, which a sink must read as incomplete.
   */
  health?: CrawlRunHealthReport;
  /**
   * Defer work with effects outside the database — deleting replaced objects,
   * notifying someone — until the run's transaction commits. The engine runs
   * the sink inside the transaction that also records the run's completion,
   * so a flush inside `consume` is not yet a commit. Absent means no
   * surrounding transaction: do the work immediately.
   */
  afterCommit?: (work: () => Promise<void>) => void;
  /**
   * When this run's items were observed, and the frozen deadline after which
   * that observation is overdue (the second expected occurrence under the
   * schedule in effect now). `freshUntil` is absent without an enabled
   * schedule: no refresh is expected, so freshness is unknown.
   */
  observedAt?: Date;
  freshUntil?: Date;
}

/**
 * Aggregate outcome of persisting a batch of raw items.
 *
 * The counters below the first three describe what a run did to records it
 * did *not* receive — the half of a crawl an operator otherwise cannot see.
 * They are optional because only a sink that reconciles absences produces
 * them.
 */
export interface CrawlSinkResult {
  created: number;
  updated: number;
  /**
   * Legacy total kept for the admin crawler UI's job row: `unchanged` plus
   * `rejected`. It answers no question on its own — read those two instead.
   */
  skipped: number;
  /** Received, matched an existing record, and changed nothing. */
  unchanged?: number;
  /** Refused: the item carried no stable identity to upsert by. */
  rejected?: number;
  /** Unseen once by a complete run — provisionally absent, still published. */
  candidateRemoved?: number;
  /** Unseen again by a complete run — confirmed gone from the source. */
  removed?: number;
  /** Seen again after being candidate/removed, and restored. */
  reactivated?: number;
  /**
   * Whether this sink recorded per-record change history for the run.
   *
   * Persisted onto the job so a later reader can tell "this run changed
   * nothing" from "nothing was recording when this run happened". Deriving
   * that from a date would be a guess about when the feature reached the
   * deployment; the run itself is the only honest witness.
   */
  changesRecorded?: boolean;
  /**
   * Per-field stats for work only the sink can measure — anything needing a
   * DB lookup, which the executor deliberately cannot do. Merged into the
   * run's health report alongside the executor's own field stats, so drift
   * detection treats both the same way (e.g. `destination.resolution`,
   * docs/engine/tour-destination-resolution.md §4).
   */
  fieldHealth?: Record<string, CrawlFieldHealth>;
}

/**
 * Domain seam between the generic crawl engine and a domain's persistence.
 *
 * The engine resolves a sink by `siteKey` and hands it the raw items a provider
 * produced; the sink normalizes and persists them into a domain store (e.g. a
 * domain module turning items into product listings). This keeps the engine —
 * targets, sessions, jobs, queue, browser — free of any domain entity.
 *
 * Implementations register themselves with the {@link CrawlResultSinkRegistry}.
 */
export interface CrawlResultSink {
  consume(
    items: RawCrawlItem[],
    ctx: CrawlSinkContext,
  ): Promise<CrawlSinkResult>;
}
