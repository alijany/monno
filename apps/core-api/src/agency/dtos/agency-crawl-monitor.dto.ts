import {
  CrawlDebugStep,
  CrawlJobEntity,
  CrawlJobStats,
} from 'src/crawler/jobs/crawl-job.entity';
import {
  CrawlFailureClass,
  CrawlIncompleteReason,
} from 'src/crawler/jobs/crawl-health.types';
import {
  CrawlJobFailureReason,
  CrawlJobStatus,
} from 'src/crawler/crawler.constants';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { TourChangeEntity } from 'src/tour/tour-change.entity';
import { TourChangeKind, TourSourceStatus } from 'src/tour/tour.constants';
import { TourEntity } from 'src/tour/tour.entity';

/**
 * The operator's read model for "which agency's crawl needs me?" (E1-13).
 *
 * Deliberately not the crawl job's status. `COMPLETED` says the worker
 * finished; it says nothing about whether the run saw the whole site, whether
 * its fields still extract, or whether it had to drop items. Those three facts
 * are already persisted on `CrawlJobStats.health`, and collapsing them into one
 * verdict is the entire job of this file — so the verdict has exactly one
 * definition, testable without a database.
 *
 * - `running` — an attempt is in flight (pending, queued or running).
 * - `failed` — the newest attempt did not complete.
 * - `warning` — it completed, but not cleanly: no health report at all,
 *   incomplete traversal, a typed failure, or items it had to reject.
 * - `healthy` — it completed with a report, complete traversal, no typed
 *   failure and nothing rejected.
 * - `never_run` — nothing has attempted this target yet.
 */
export type AgencyCrawlHealth =
  | 'running'
  | 'failed'
  | 'warning'
  | 'healthy'
  | 'never_run';

/**
 * Whether the crawl is set to repeat, kept apart from {@link AgencyCrawlHealth}
 * on purpose: a paused schedule whose last run was clean is still `healthy`,
 * and a running schedule does not make a broken crawl well. Merging them
 * produced the one sentence an operator cannot act on.
 */
export type AgencyCrawlScheduleState = 'scheduled' | 'paused' | 'unscheduled';

/**
 * Whether the whole source was read recently enough, kept apart from health:
 * a clean last run can still be overdue, and a late refresh does not make a
 * broken crawl well.
 *
 * - `current` — complete coverage (or, never verified, the enrollment anchor)
 *   is inside its frozen deadline.
 * - `overdue` — that deadline passed with no newer complete coverage.
 * - `unknown` — no enabled schedule ever set a deadline.
 */
export type AgencyCrawlCoverageState = 'current' | 'overdue' | 'unknown';

/** Source coverage freshness (docs/engine/e1-extraction-engine.md). */
export interface AgencyCrawlCoverage {
  state: AgencyCrawlCoverageState;
  /**
   * When the newest run with an explicitly complete traversal started. Absent
   * means never verified — never a successful read at some other time.
   */
  lastCompleteRefreshAt?: string;
  /** The frozen deadline that evidence (or enrollment) is held to. */
  dueAt?: string;
}

/** Which way the tour volume moved between the last two completed runs. */
export type CrawlVolumeDirection =
  | 'increase'
  | 'decrease'
  | 'unchanged'
  /** Fewer than two completed runs — "no comparison yet", never a zero change. */
  | 'none';

/**
 * The change in `found` between the last two completed runs.
 *
 * `reliable` is the load-bearing field. A run that stopped early saw a subset
 * of the site, so a smaller `found` is evidence about the *run*, not about the
 * agency's inventory. Both endpoints must carry a structured complete traversal
 * before the comparison may be presented as a real change; otherwise the values
 * are still shown, and marked incomplete.
 */
export interface CrawlVolumeComparison {
  direction: CrawlVolumeDirection;
  latest?: number;
  previous?: number;
  /** `latest - previous`; absent when there is nothing to compare. */
  delta?: number;
  reliable: boolean;
}

/** One point on the agency detail's volume trend. */
export interface CrawlVolumePoint {
  jobId: number;
  at: string;
  found: number;
  /** False when that run's traversal was incomplete or unreported. */
  complete: boolean;
}

/** The inventory effect of one run, zero-filled (mirrors `CrawlJobStats`). */
export interface CrawlRunCounters {
  found: number;
  created: number;
  updated: number;
  unchanged: number;
  /** Seen but unusable — no stable identity could be produced. */
  rejected: number;
  /** Missing once and still public. Not a removal. */
  candidateRemoved: number;
  removed: number;
  reactivated: number;
}

/** One run as the timeline lists it: lifecycle, effect, completeness. */
export interface AgencyCrawlRun {
  id: number;
  status: CrawlJobStatus;
  /**
   * Why a failed run failed, when the engine's lifecycle decided it — an
   * interruption, a timeout, a run the queue never took. Absent for an
   * ordinary crawl error and for every non-failed run.
   */
  failureReason?: CrawlJobFailureReason;
  queuedAt: string;
  startedAt?: string;
  finishedAt?: string;
  /** Milliseconds between start and finish; absent while still running. */
  durationMs?: number;
  counters: CrawlRunCounters;
  /** Undefined when the run reported no traversal at all. */
  traversalComplete?: boolean;
  /** Whether a debug trace exists for this run (never the trace itself). */
  debugAvailable: boolean;
}

/** One typed failure, stripped of everything an overview must not carry. */
export interface AgencyCrawlFailure {
  class: CrawlFailureClass;
  pageType?: string;
  field?: string;
  url?: string;
  count?: number;
  /** Bounded sample of what did or did not match. */
  evidence?: string;
}

/** Per-field extraction quality, only for fields worth an operator's time. */
export interface AgencyCrawlFieldIssue {
  field: string;
  fillRate: number;
  transformFailed: number;
}

/**
 * One run in full: everything {@link AgencyCrawlRun} carries, plus the bounded
 * diagnosis. `snapshotRef`, `ruleId` and the recipe body never appear here —
 * those are repair inputs, not operator facts.
 */
export interface AgencyCrawlRunDetail extends AgencyCrawlRun {
  /** Bounded; the full text stays in the log. */
  error?: string;
  pagesFetched?: number;
  pagesFailed?: number;
  incompleteReasons: CrawlIncompleteReason[];
  failures: AgencyCrawlFailure[];
  /** Fields with a transform failure or a fill rate below 100%. */
  fieldIssues: AgencyCrawlFieldIssue[];
  /**
   * Whether this run recorded per-tour change history at all.
   *
   * False for every run that predates the recording, and the reason an empty
   * {@link changes} may never be rendered as "no tour changed" — the run
   * simply never said. Read from the run itself rather than from a date,
   * because a date only guesses when the feature reached the deployment.
   */
  changesRecorded: boolean;
  /** Bounded; {@link changesTotal} is the honest count behind it. */
  changes: TourChangeRow[];
  changesTotal: number;
}

// --- per-tour change history (E1-13) -----------------------------------

/**
 * The tour a change points at, and where that tour stands *now*.
 *
 * Current facts on purpose, and kept apart from the events in the UI: they are
 * read from the live row, so they describe today, not the run being examined.
 */
export interface TourChangeTourRef {
  id: number;
  /** Bounded; an untitled tour prints as an explicit gap, never a guess. */
  title?: string;
  sourceUrl?: string;
  sourceStatus: TourSourceStatus;
  sourceSeenAt: string;
}

/**
 * One recorded change: who, when, which run, which transition.
 *
 * Never the raw payload, the field values, the recipe rule or a snapshot —
 * those are repair inputs and a storage/privacy contract of their own. The
 * tour reference above is what identifies the affected inventory.
 */
export interface TourChangeRow {
  id: number;
  kind: TourChangeKind;
  at: string;
  jobId: number;
  jobStatus: CrawlJobStatus;
  tour: TourChangeTourRef;
}

export interface AgencyTourChangesResponse {
  items: TourChangeRow[];
  meta: { page: number; limit: number; total: number; pageCount: number };
}

/** One tour's ordered history, under the tour's current source presence. */
export interface TourChangeTimelineResponse {
  tour: TourChangeTourRef;
  /** Newest first, capped at {@link TOUR_TIMELINE_EVENTS}. */
  events: TourChangeRow[];
  total: number;
}

/** The agency's website, as the monitor identifies it. */
export interface AgencyCrawlSource {
  channelId: number;
  targetId: number;
  /** Hostname only — the row's identifying fact, safe to print `dir="ltr"`. */
  host: string;
  address: string;
}

export interface AgencyCrawlSchedule {
  state: AgencyCrawlScheduleState;
  cron?: string;
  timezone?: string;
  /** Only while the schedule is enabled. */
  nextRunAt?: string;
}

/** One agency row in the monitoring overview. */
export interface AgencyCrawlSummaryRow {
  agencyId: number;
  agencyName: string;
  source: AgencyCrawlSource;
  health: AgencyCrawlHealth;
  coverage: AgencyCrawlCoverage;
  schedule: AgencyCrawlSchedule;
  /** The newest non-canceled attempt, whatever became of it. */
  lastAttemptAt?: string;
  /** The newest attempt that actually completed. */
  lastSuccessAt?: string;
  latestFound?: number;
  volume: CrawlVolumeComparison;
}

/**
 * The four numbers above the list, which partition the agencies: needs
 * attention (failed, warning or overdue), then running, healthy and never run
 * among the rest.
 */
export interface AgencyCrawlHealthCounts {
  needsAttention: number;
  running: number;
  healthy: number;
  neverRun: number;
}

export interface AgencyCrawlSummaryResponse {
  /** Always over every configured agency, never over the filtered page. */
  counts: AgencyCrawlHealthCounts;
  items: AgencyCrawlSummaryRow[];
  meta: { page: number; limit: number; total: number; pageCount: number };
}

/** One agency's monitoring page: the header answer plus its recent runs. */
export interface AgencyCrawlDetailResponse extends AgencyCrawlSummaryRow {
  /** Oldest to newest, so a trend reads left to right. */
  trend: CrawlVolumePoint[];
  runs: AgencyCrawlRun[];
  runsMeta: { page: number; limit: number; total: number; pageCount: number };
}

// --- derivation --------------------------------------------------------

/** How many completed runs the detail's trend plots. */
export const CRAWL_TREND_POINTS = 10;

/** How many runs one agency's timeline returns. */
export const CRAWL_TIMELINE_RUNS = 20;

/** How many tour changes one page of the agency's change list returns. */
export const TOUR_CHANGES_PAGE = 20;

/** How many change rows a run detail carries before deferring to the list. */
export const CRAWL_RUN_CHANGES = 50;

/** How many events one tour's timeline returns. */
export const TOUR_TIMELINE_EVENTS = 50;

/** Enough of a title to recognise the tour; never a description dump. */
const MAX_TITLE = 160;

/** Enough evidence to recognise the failure; not enough to be a page dump. */
const MAX_EVIDENCE = 240;

/** Enough of an exception to route it; never a full stack trace. */
const MAX_ERROR = 300;

/** Attempts in flight — the states that must outrank any older verdict. */
const IN_FLIGHT: CrawlJobStatus[] = [
  CrawlJobStatus.PENDING,
  CrawlJobStatus.QUEUED,
  CrawlJobStatus.RUNNING,
];

/**
 * The health verdict for one agency, from its newest *non-canceled* attempt.
 *
 * The caller owes this function that exclusion: a canceled run is a run someone
 * stopped, not an outcome, and letting it stand in for the last real attempt
 * would report a working crawl as unknown.
 */
export function crawlHealthOf(
  job: CrawlJobEntity | null | undefined,
): AgencyCrawlHealth {
  if (!job) return 'never_run';
  if (IN_FLIGHT.includes(job.status)) return 'running';
  if (job.status === CrawlJobStatus.FAILED) return 'failed';
  if (job.status !== CrawlJobStatus.COMPLETED) return 'never_run';

  const health = job.stats?.health;
  // A completed run with no report is not evidence of a clean run: the
  // provider never told us what it saw, so "healthy" would be invented.
  if (!health) return 'warning';
  if (!health.traversal?.complete) return 'warning';
  if (health.failures?.length) return 'warning';
  if ((job.stats?.rejected ?? 0) > 0) return 'warning';
  return 'healthy';
}

/** Whether this run observed the whole source. Absent report ⇒ not complete. */
export function traversalComplete(
  stats: CrawlJobStats | undefined,
): boolean | undefined {
  return stats?.health ? !!stats.health.traversal?.complete : undefined;
}

/**
 * Compare the tour volume of two completed runs, newest first.
 *
 * Never reports a direction it cannot stand behind: with one run there is no
 * comparison, and with an incomplete traversal at either end the numbers are
 * returned but `reliable` is false, because a run that saw half the site
 * finding half the tours is not a decrease.
 */
export function compareVolume(
  latest?: CrawlJobEntity,
  previous?: CrawlJobEntity,
): CrawlVolumeComparison {
  const latestFound = latest?.stats?.found;
  const previousFound = previous?.stats?.found;

  if (latestFound == null || previousFound == null) {
    return { direction: 'none', latest: latestFound, reliable: false };
  }

  const delta = latestFound - previousFound;
  return {
    direction: delta > 0 ? 'increase' : delta < 0 ? 'decrease' : 'unchanged',
    latest: latestFound,
    previous: previousFound,
    delta,
    reliable:
      traversalComplete(latest?.stats) === true &&
      traversalComplete(previous?.stats) === true,
  };
}

export function toRunCounters(
  stats: CrawlJobStats | undefined,
): CrawlRunCounters {
  return {
    found: stats?.found ?? 0,
    created: stats?.created ?? 0,
    updated: stats?.updated ?? 0,
    unchanged: stats?.unchanged ?? 0,
    rejected: stats?.rejected ?? 0,
    candidateRemoved: stats?.candidateRemoved ?? 0,
    removed: stats?.removed ?? 0,
    reactivated: stats?.reactivated ?? 0,
  };
}

/** The list projection of a run: lifecycle and effect, nothing internal. */
export function toRun(job: CrawlJobEntity): AgencyCrawlRun {
  const started = job.startedAt;
  const finished = job.finishedAt;
  return {
    id: job.id,
    status: job.status,
    failureReason:
      job.status === CrawlJobStatus.FAILED &&
      job.failureReason !== CrawlJobFailureReason.ERROR
        ? job.failureReason ?? undefined
        : undefined,
    queuedAt: job.created_at.toISOString(),
    startedAt: started?.toISOString(),
    finishedAt: finished?.toISOString(),
    durationMs:
      started && finished ? finished.getTime() - started.getTime() : undefined,
    counters: toRunCounters(job.stats),
    traversalComplete: traversalComplete(job.stats),
    debugAvailable: !!(job.debug as CrawlDebugStep[] | undefined)?.length,
  };
}

/**
 * The run projection with its diagnosis — the only place typed failures and
 * field quality cross the API boundary, and still without `snapshotRef`,
 * `ruleId`, the recipe version or an unbounded exception.
 */
export function toRunDetail(
  job: CrawlJobEntity,
  changes: TourChangeEntity[],
  changesTotal: number,
): AgencyCrawlRunDetail {
  const health = job.stats?.health;
  const fields = health?.fields ?? {};

  return {
    ...toRun(job),
    changesRecorded: job.stats?.changesRecorded === true,
    changes: changes.map(toTourChange),
    changesTotal,
    error: job.error ? job.error.slice(0, MAX_ERROR) : undefined,
    pagesFetched: health?.pages?.fetched,
    pagesFailed: health?.pages?.failed,
    incompleteReasons: health?.traversal?.reasons ?? [],
    failures: (health?.failures ?? []).map((failure) => ({
      class: failure.class,
      pageType: failure.pageType,
      field: failure.field,
      url: failure.url,
      count: failure.count,
      evidence: failure.evidence?.slice(0, MAX_EVIDENCE),
    })),
    // Only the fields worth an operator's attention: a field that filled every
    // attempt and transformed cleanly has nothing to say on this screen.
    fieldIssues: Object.entries(fields)
      .filter(([, stat]) => stat.transformFailed > 0 || stat.fillRate < 1)
      .map(([field, stat]) => ({
        field,
        fillRate: stat.fillRate,
        transformFailed: stat.transformFailed,
      })),
  };
}

/** The tour's identity and current source presence — no extraction internals. */
export function toTourRef(tour: TourEntity): TourChangeTourRef {
  return {
    id: tour.id,
    title: tour.title ? tour.title.slice(0, MAX_TITLE) : undefined,
    sourceUrl: tour.sourceUrl ?? undefined,
    sourceStatus: tour.sourceStatus,
    sourceSeenAt: tour.sourceSeenAt.toISOString(),
  };
}

/**
 * One change as the monitor lists it.
 *
 * The run's status travels with the row because a change decided by a run that
 * later failed is read differently from one a clean run committed, and the
 * grouped list must not send the reader to run detail to find that out.
 */
export function toTourChange(change: TourChangeEntity): TourChangeRow {
  return {
    id: change.id,
    kind: change.kind,
    at: change.created_at.toISOString(),
    jobId: change.job.id,
    jobStatus: change.job.status,
    tour: toTourRef(change.tour),
  };
}

/**
 * Hostname of a channel address, for the row's identifying line.
 *
 * Falls back to the stored string: the address is normalized on the way in, so
 * a value `URL` refuses is a row worth showing as it is rather than hiding.
 */
export function hostOf(address: string): string {
  try {
    return new URL(address).host;
  } catch {
    return address;
  }
}

/** Freshness of a source's complete coverage, as of `now`. */
export function coverageOf(
  target: Pick<CrawlTargetEntity, 'coverageVerifiedAt' | 'coverageDueAt'>,
  now = new Date(),
): AgencyCrawlCoverage {
  const due = target.coverageDueAt;
  return {
    state: !due ? 'unknown' : now < due ? 'current' : 'overdue',
    lastCompleteRefreshAt: target.coverageVerifiedAt?.toISOString(),
    dueAt: due?.toISOString(),
  };
}

/** Where a row is counted and filtered: attention outranks every verdict. */
export type AgencyCrawlBucket =
  | 'attention'
  | 'running'
  | 'healthy'
  | 'never_run';

export function bucketOf(
  row: Pick<AgencyCrawlSummaryRow, 'health' | 'coverage'>,
): AgencyCrawlBucket {
  if (
    row.health === 'failed' ||
    row.health === 'warning' ||
    row.coverage.state === 'overdue'
  ) {
    return 'attention';
  }
  return row.health as AgencyCrawlBucket;
}

/**
 * Attention first, then in-flight, then by the oldest successful crawl.
 *
 * The tail rule does double duty: an agency that has never been read has no
 * success date at all, so sorting undefined first puts unproven crawls above
 * proven ones without a rank of their own.
 */
export function compareSummaryRows(
  a: AgencyCrawlSummaryRow,
  b: AgencyCrawlSummaryRow,
): number {
  const rank = (row: AgencyCrawlSummaryRow) =>
    row.health === 'failed'
      ? 0
      : bucketOf(row) === 'attention'
      ? 1
      : row.health === 'running'
      ? 2
      : 3;

  const byRank = rank(a) - rank(b);
  if (byRank !== 0) return byRank;

  const successA = a.lastSuccessAt ? Date.parse(a.lastSuccessAt) : -Infinity;
  const successB = b.lastSuccessAt ? Date.parse(b.lastSuccessAt) : -Infinity;
  if (successA !== successB) return successA - successB;

  return a.agencyName.localeCompare(b.agencyName);
}

/** The four headline numbers, over every configured agency. */
export function countHealth(
  rows: AgencyCrawlSummaryRow[],
): AgencyCrawlHealthCounts {
  const count = (bucket: AgencyCrawlBucket) =>
    rows.filter((row) => bucketOf(row) === bucket).length;
  return {
    needsAttention: count('attention'),
    running: count('running'),
    healthy: count('healthy'),
    neverRun: count('never_run'),
  };
}
