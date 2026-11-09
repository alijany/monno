// Mirror of the backend crawler enums/contracts (apps/core-api/src/crawler).
// Kept in the domain per the frontend's domain-driven convention.

export enum CrawlTargetStatus {
  READY = 'ready',
  RUNNING = 'running',
  ERROR = 'error',
  NOT_CONFIGURED = 'not_configured',
}

export enum TargetAccessibility {
  ONLINE = 'online',
  OFFLINE = 'offline',
  UNKNOWN = 'unknown',
}

export enum CrawlJobStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELED = 'canceled',
}

export interface CrawlTarget {
  id: number;
  siteKey: string;
  name: string;
  baseUrl: string;
  startPath?: string;
  status: CrawlTargetStatus;
  accessibility: TargetAccessibility;
  requiresAuth: boolean;
  lastError?: string;
  lastCrawledAt?: string;
  config?: Record<string, unknown>;
}

export interface ProviderMetadata {
  siteKey: string;
  displayName: string;
  requiresAuth: boolean;
}

export interface CrawlSchedule {
  targetId: number;
  target?: { id: number; name: string; siteKey: string };
  enabled: boolean;
  cron: string;
  timezone: string;
  lastRunAt?: string;
  lastJobId?: number;
  nextRunAt?: string;
}

export interface UpsertScheduleDto {
  cron: string;
  timezone?: string;
  enabled?: boolean;
}

export interface CrawlJobStats {
  found?: number;
  created?: number;
  updated?: number;
  skipped?: number;
}

/** One persisted debug breadcrumb (mirror of backend CrawlDebugStep). */
export interface CrawlDebugStep {
  name: string;
  at: string;
  info?: string;
  url?: string;
  level?: 'info' | 'warn' | 'error';
  screenshotUrl?: string;
}

export interface CrawlJob {
  id: number;
  target: CrawlTarget;
  status: CrawlJobStatus;
  stats?: CrawlJobStats;
  /** Step-by-step trace with screenshots; present only for debug-mode runs. */
  debug?: CrawlDebugStep[];
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  created_at: string;
}

export interface CreateJobDto {
  params?: Record<string, unknown>;
}

/**
 * The two operator questions this screen answers: what is configured, and how
 * the configured crawls are doing. Deployment health is outside the product
 * surface.
 */
export const CRAWLER_TABS = ['websites', 'monitoring'] as const;

export type CrawlerTab = (typeof CRAWLER_TABS)[number];

// --- "add test website" wizard (composes crawler + agency + extraction) ---
// Mirrors the backend DTOs; only the fields the wizard actually sends.

/** `agency-site` is the one siteKey every recipe-driven agency crawl shares. */
export const AGENCY_SITE_KEY = 'agency-site';

export interface CreateCrawlTargetDto {
  siteKey: string;
  name: string;
  baseUrl: string;
  requiresAuth?: boolean;
}

export interface CreateAgencyDto {
  name: string;
}

export interface PilotAgency {
  id: number;
  name: string;
  status: string;
}

export interface CreateAgencyChannelDto {
  type: 'website';
  address: string;
  optIn?: boolean;
  crawlTargetId?: number;
}

export interface PilotAgencyChannel {
  id: number;
  type: string;
  address: string;
  optIn: boolean;
}

export interface CreateRecipeDto {
  targetId: number;
  spec: Record<string, unknown>;
  notes?: string;
}

// --- recipe validation (M3 harness — mirrors apps/core-api/src/extraction) ---

export enum RecipeStatus {
  DRAFT = 'draft',
  VALIDATING = 'validating',
  ACTIVE = 'active',
  REJECTED = 'rejected',
  RETIRED = 'retired',
}

export interface FieldComparisonDetail {
  samples: number;
  matches: number;
  bothNull: number;
  valueMismatch: number;
  recipeOnly: number;
  llmOnly: number;
  uncomparable: number;
}

/** Latest validation run's outcome — single-slot, no history (backend stores only one). */
export interface RecipeValidationMeta {
  sampleSize?: number;
  perFieldAccuracy?: Record<string, number>;
  gatePassed?: boolean;
  perFieldDetail?: Record<string, FieldComparisonDetail>;
  gateFailures?: string[];
  skippedFields?: string[];
  labelFailures?: number;
  model?: string;
  costUsd?: number;
  validatedAt?: string;
}

export interface RecipeVersion {
  id: number;
  target: number | { id: number };
  version: number;
  status: RecipeStatus;
  notes?: string;
  validation?: RecipeValidationMeta;
  created_at?: string;
  /**
   * The stored spec, normalized by the server. Present so a new version can
   * start from an existing one — the common edit is a rule or two on a recipe
   * that already mostly works, and retyping it from scratch is how the parts
   * that *were* right get broken.
   */
  spec?: Record<string, unknown>;
}

/** One `path`-scoped complaint from the DSL schema, as the API returns them. */
export interface RecipeSpecIssue {
  path: string;
  message: string;
}

export interface GroundTruthVariant {
  hotelName: string | null;
  roomBasis: string | null;
  priceText: string | null;
}

export interface GroundTruthExtraction {
  title: string | null;
  destination: string | null;
  origin: string | null;
  nights: number | null;
  hotelName: string | null;
  hotelStars: number | null;
  departureDateText: string | null;
  returnDateText: string | null;
  priceText: string | null;
  capacityStatus: 'available' | 'filled' | 'unknown';
  variants: GroundTruthVariant[];
}

export interface SiteSample {
  id: number;
  url: string;
  pageType: string;
  snapshotRef?: string;
  labeledExtraction: GroundTruthExtraction;
  labeledAt: string;
  model?: string;
  recipeVersion?: number;
}

export interface ValidationComparisonReport {
  sampleCount: number;
  perFieldAccuracy: Record<string, number>;
  perFieldDetail: Record<string, FieldComparisonDetail>;
  gatePassed: boolean;
  gateFailures: string[];
  skippedFields: string[];
}

export interface RegressionRunResult {
  recipeId: number;
  targetId: number;
  report: ValidationComparisonReport;
  replayed: number;
  skipped: { url: string; reason: string }[];
}

export interface ValidateRecipeDto {
  sampleSize?: number;
  maxUrls?: number;
  model?: string;
}

export interface ValidateRecipeResponse {
  recipeId: number;
  queued: true;
  jobId: string | number;
}

// --- crawl monitoring (mirrors apps/core-api/src/agency/dtos/agency-crawl-monitor.dto.ts) ---

/**
 * One agency's crawl verdict. Not the job status: a run can be `completed` and
 * still have seen half the site, so `warning` is a real, separate answer and
 * `completed` alone never renders as healthy.
 */
export type AgencyCrawlHealth =
  | 'running'
  | 'failed'
  | 'warning'
  | 'healthy'
  | 'never_run';

/** Kept apart from health: a paused crawl can still have read cleanly. */
export type AgencyCrawlScheduleState = 'scheduled' | 'paused' | 'unscheduled';

/** The health values the filter offers; `attention` is failed + warning. */
export const CRAWL_HEALTH_FILTERS = [
  'attention',
  'running',
  'healthy',
  'never_run',
] as const;

export type AgencyCrawlHealthFilter = (typeof CRAWL_HEALTH_FILTERS)[number];

export type CrawlVolumeDirection =
  | 'increase'
  | 'decrease'
  | 'unchanged'
  /** Fewer than two completed runs — "no comparison yet". */
  | 'none';

export interface CrawlVolumeComparison {
  direction: CrawlVolumeDirection;
  latest?: number;
  previous?: number;
  delta?: number;
  /**
   * False when either endpoint's traversal was incomplete or unreported. A
   * decrease measured against a partial crawl is not evidence of lost tours,
   * so the UI must present it as incomplete data rather than as a change.
   */
  reliable: boolean;
}

export interface CrawlVolumePoint {
  jobId: number;
  at: string;
  found: number;
  complete: boolean;
}

export interface CrawlRunCounters {
  found: number;
  created: number;
  updated: number;
  unchanged: number;
  rejected: number;
  /** Missing once and still public — never labeled "removed". */
  candidateRemoved: number;
  removed: number;
  reactivated: number;
}

/**
 * Why a failed run failed, when the crawl engine's own lifecycle decided it
 * (mirror of the backend `CrawlJobFailureReason`, minus the plain `error`).
 */
export type CrawlRunFailureReason =
  | 'interrupted'
  | 'timed_out'
  | 'dispatch_failed'
  | 'legacy_unknown';

export interface AgencyCrawlRun {
  id: number;
  status: CrawlJobStatus;
  /** Absent for an ordinary crawl error and for every non-failed run. */
  failureReason?: CrawlRunFailureReason;
  queuedAt: string;
  startedAt?: string;
  finishedAt?: string;
  durationMs?: number;
  counters: CrawlRunCounters;
  /** Undefined when the run reported no traversal at all. */
  traversalComplete?: boolean;
  debugAvailable: boolean;
}

/** Failure taxonomy (mirror of the backend `CrawlFailureClass`). */
export type CrawlFailureClass =
  | 'FETCH_FAILED'
  | 'FETCH_BLOCKED'
  | 'DETECT_FAILED'
  | 'NAV_BROKEN'
  | 'FIELD_MISSING'
  | 'FIELD_INVALID'
  | 'VOLUME_ANOMALY';

/** Why a run could not observe the complete inventory. */
export type CrawlIncompleteReason =
  | 'LIMIT_TRUNCATED'
  | 'PAGE_FAILED'
  | 'NAVIGATION_BROKEN'
  | 'IDENTITY_REJECTED';

export interface AgencyCrawlFailure {
  class: CrawlFailureClass;
  pageType?: string;
  field?: string;
  url?: string;
  count?: number;
  evidence?: string;
}

export interface AgencyCrawlFieldIssue {
  field: string;
  fillRate: number;
  transformFailed: number;
}

export interface AgencyCrawlRunDetail extends AgencyCrawlRun {
  error?: string;
  pagesFetched?: number;
  pagesFailed?: number;
  incompleteReasons: CrawlIncompleteReason[];
  failures: AgencyCrawlFailure[];
  fieldIssues: AgencyCrawlFieldIssue[];
  /**
   * False for a run older than change recording. An empty `changes` under it
   * means "this run never said", which is not the same answer as "nothing
   * changed" and must never be rendered as one.
   */
  changesRecorded: boolean;
  /** Bounded; `changesTotal` is the real count. */
  changes: TourChangeRow[];
  changesTotal: number;
}

// --- per-tour change history (E1-13) ---

/** Where a tour stands in its source channel right now. */
export type TourSourceStatus = 'active' | 'candidate_removed' | 'removed';

/**
 * One meaningful thing a run did to one tour. Unchanged observations are
 * deliberately not events — freshness is `sourceSeenAt`, not a history row.
 */
export const TOUR_CHANGE_KINDS = [
  'created',
  'updated',
  'reactivated',
  'missing_once',
  'removed',
] as const;

export type TourChangeKind = (typeof TOUR_CHANGE_KINDS)[number];

/** The affected tour and its *current* presence — not its state at the time. */
export interface TourChangeTourRef {
  id: number;
  title?: string;
  sourceUrl?: string;
  sourceStatus: TourSourceStatus;
  sourceSeenAt: string;
}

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
  meta: PageMeta;
}

export interface TourChangeTimelineResponse {
  tour: TourChangeTourRef;
  /** Newest first, bounded by the server. */
  events: TourChangeRow[];
  total: number;
}

export interface AgencyCrawlSource {
  channelId: number;
  targetId: number;
  host: string;
  address: string;
}

export interface AgencyCrawlSchedule {
  state: AgencyCrawlScheduleState;
  cron?: string;
  timezone?: string;
  nextRunAt?: string;
}

/**
 * Whether the whole source was read recently enough — separate from health
 * (mirror of the backend `AgencyCrawlCoverage`).
 */
export type AgencyCrawlCoverageState = 'current' | 'overdue' | 'unknown';

export interface AgencyCrawlCoverage {
  state: AgencyCrawlCoverageState;
  /** Absent means the source was never read completely. */
  lastCompleteRefreshAt?: string;
  /** The frozen deadline; absent while no enabled schedule sets one. */
  dueAt?: string;
}

export interface AgencyCrawlSummaryRow {
  agencyId: number;
  agencyName: string;
  source: AgencyCrawlSource;
  health: AgencyCrawlHealth;
  coverage: AgencyCrawlCoverage;
  schedule: AgencyCrawlSchedule;
  lastAttemptAt?: string;
  lastSuccessAt?: string;
  latestFound?: number;
  volume: CrawlVolumeComparison;
}

export interface AgencyCrawlHealthCounts {
  needsAttention: number;
  running: number;
  healthy: number;
  neverRun: number;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  pageCount: number;
}

export interface AgencyCrawlSummaryResponse {
  /** Over every configured agency, not over the filtered page. */
  counts: AgencyCrawlHealthCounts;
  items: AgencyCrawlSummaryRow[];
  meta: PageMeta;
}

/**
 * The two questions one agency's monitoring page answers: how its runs went,
 * and which tours those runs actually changed.
 */
export const AGENCY_MONITOR_TABS = ['runs', 'changes'] as const;

export type AgencyMonitorTab = (typeof AGENCY_MONITOR_TABS)[number];

export interface AgencyCrawlDetailResponse extends AgencyCrawlSummaryRow {
  /** Oldest to newest. */
  trend: CrawlVolumePoint[];
  runs: AgencyCrawlRun[];
  runsMeta: PageMeta;
}

/**
 * The statuses that mean an attempt is still in flight — the one condition
 * that turns polling on, in both the list and the detail.
 */
export const IN_FLIGHT_JOB_STATUSES: CrawlJobStatus[] = [
  CrawlJobStatus.PENDING,
  CrawlJobStatus.QUEUED,
  CrawlJobStatus.RUNNING,
];
