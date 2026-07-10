/**
 * Structured health/failure reporting for a crawl run — the crawler→AI
 * contract from docs/engine/e1-extraction-engine.md §4–5. Engine-level types:
 * any provider may populate them; the recipe executor always does. Drift
 * detection and AI repair consume these instead of free-text errors.
 */

/**
 * Failure taxonomy. `FETCH_*` classes are infra/ops problems and must never
 * trigger AI repair; the rest identify which part of an extraction procedure
 * became invalid.
 */
export enum CrawlFailureClass {
  /** Network error, timeout, 5xx after retries. */
  FETCH_FAILED = 'FETCH_FAILED',
  /** 403/429/anti-bot interception. */
  FETCH_BLOCKED = 'FETCH_BLOCKED',
  /** Page fetched but its page-type `detect` assertions failed. */
  DETECT_FAILED = 'DETECT_FAILED',
  /** A follow/paginate rule matched nothing; traversal starved. */
  NAV_BROKEN = 'NAV_BROKEN',
  /** A field's selectors matched zero nodes below the fill-rate threshold. */
  FIELD_MISSING = 'FIELD_MISSING',
  /** A field matched but its transform/type-check failed. */
  FIELD_INVALID = 'FIELD_INVALID',
  /** Items found ≪ rolling baseline with no explicit failure. */
  VOLUME_ANOMALY = 'VOLUME_ANOMALY',
}

/** One scoped failure with the evidence a repair prompt is assembled from. */
export interface CrawlFailureRecord {
  class: CrawlFailureClass;
  /** Version of the extraction procedure that produced the failure. */
  recipeVersion?: number;
  /** Page type the failing rule belongs to (e.g. `listing`, `detail`). */
  pageType?: string;
  /** Identifier of the failing rule within the recipe. */
  ruleId?: string;
  /** Field name, for FIELD_* classes. */
  field?: string;
  /** URL of a page exhibiting the failure. */
  url?: string;
  /** Object-storage key of the stored page snapshot (HTML/a11y). */
  snapshotRef?: string;
  /** Short samples of what did/didn't match, for the repair prompt. */
  evidence?: string;
  /** How many pages/items exhibited this failure during the run. */
  count?: number;
}

/** Per-field extraction stats for one run. */
export interface CrawlFieldHealth {
  attempted: number;
  matched: number;
  filled: number;
  transformFailed: number;
  /** filled / attempted, 0..1. */
  fillRate: number;
}

/** Aggregate health of one crawl run, persisted on the job's stats. */
export interface CrawlRunHealthReport {
  pages: {
    fetched: number;
    failed: number;
    byPageType?: Record<string, number>;
  };
  fields?: Record<string, CrawlFieldHealth>;
  itemsFound: number;
  /** Rolling baseline (e.g. median of last N runs) for anomaly detection. */
  baselineItems?: number;
  failures: CrawlFailureRecord[];
}
