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

export enum CrawlerAuthStatus {
  LOGIN_REQUIRED = 'login_required',
  OTP_PENDING = 'otp_pending',
  LOGGED_IN = 'logged_in',
  ERROR = 'error',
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

export interface AuthView {
  targetId: number;
  authStatus: CrawlerAuthStatus;
  phone?: string;
  expiresAt?: string;
  lastError?: string;
}

export interface ProviderMetadata {
  siteKey: string;
  displayName: string;
  requiresAuth: boolean;
}

export interface BrowserHealth {
  available: boolean;
  configured: boolean;
  engine?: string;
  browserConnected?: boolean;
  activeTabs?: number;
  activeSessions?: number;
  error?: string;
}

// --- resource metrics (capacity model) --------------------------------
// Mirror of apps/core-api/src/crawler/metrics/resource-metrics.types.ts

export interface ResourceSample {
  at: number;
  api: {
    cgroupMemBytes?: number;
    cgroupMemLimitBytes?: number | null;
    cgroupCpuUsageUsec?: number;
    nodeRssBytes: number;
    nodeHeapUsedBytes: number;
    nodeCpuUsec: number;
  };
  browser: {
    available: boolean;
    browserRunning?: boolean;
    activeTabs?: number;
    activeSessions?: number;
    sidecarRssMb?: number;
    containerMemBytes?: number;
    containerCpuUsec?: number;
  };
}

export interface DerivedMetrics {
  windowMs: number;
  apiCpuCores?: number;
  browserCpuCores?: number;
  apiMemMb?: number;
  browserMemMb?: number;
  activeTabs?: number;
  memMbPerTab?: number;
  cpuCoresPerTab?: number;
}

export interface MetricsSnapshot {
  sample: ResourceSample;
  derived: DerivedMetrics;
  host: { cpuCount: number; totalMemMb: number };
}

export interface JobResourceStats {
  wallMs: number;
  apiCpuMs: number;
  peakApiMemMb?: number;
  peakBrowserMemMb?: number;
  peakActiveTabs?: number;
  items?: number;
  itemsPerMinute?: number;
  apiCpuSecPerItem?: number;
}

export interface CrawlSchedule {
  targetId: number;
  target?: { id: number; name: string; siteKey: string };
  enabled: boolean;
  cron: string;
  timezone: string;
  crawlDelayMs?: number;
  maxScrolls?: number;
  lastRunAt?: string;
  lastJobId?: number;
  nextRunAt?: string;
}

export interface UpsertScheduleDto {
  cron: string;
  timezone?: string;
  crawlDelayMs?: number;
  maxScrolls?: number;
  enabled?: boolean;
}

export interface CrawlJobStats {
  found?: number;
  created?: number;
  updated?: number;
  skipped?: number;
  resource?: JobResourceStats;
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

export interface CrawlJobsResponse {
  items: CrawlJob[];
  meta: { page: number; limit: number; total: number; pageCount: number };
}

export interface CreateJobDto {
  params?: Record<string, unknown>;
}

// --- "add test target" wizard (composes crawler + agency + extraction) ---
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

/**
 * An agency as the linking wizard sees it — the subset of the admin projection
 * (`AgencyReviewItem`) needed to decide whether a crawl target may attach to it.
 */
export interface LinkableAgency {
  id: number;
  name: string;
  status: string;
  website?: {
    /** Channel id — the thing a crawl target is attached to. */
    id: number;
    url: string;
    crawlConsent: boolean;
    reviewStatus: 'pending' | 'approved' | 'rejected';
    linked: boolean;
  };
}

/**
 * Why an agency can't be attached to right now, in pipeline order. Two of these
 * must never be worked around, for different reasons: consent is the agency's
 * own act (E4-8) and ingesting without it is the product's hard rule
 * (`TourSink` refuses), while acceptance is *our* act (E4-10) and pointing a
 * crawler at an address no human has opened is how we would find out the hard
 * way. Both are re-checked server-side — this list exists so the picker and the
 * server cannot disagree, not as the enforcement itself.
 */
export type LinkBlocker =
  | 'no-website'
  | 'no-consent'
  | 'not-reviewed'
  | 'website-rejected'
  | 'already-linked';

export function linkBlocker(agency: LinkableAgency): LinkBlocker | null {
  if (!agency.website) return 'no-website';
  if (!agency.website.crawlConsent) return 'no-consent';
  if (agency.website.reviewStatus === 'rejected') return 'website-rejected';
  if (agency.website.reviewStatus !== 'approved') return 'not-reviewed';
  if (agency.website.linked) return 'already-linked';
  return null;
}

export const linkBlockerText: Record<LinkBlocker, string> = {
  'no-website': 'وب‌سایتی معرفی نکرده',
  'no-consent': 'اجازهٔ خزش نداده',
  // Names the operator's own next move, not a fact about the agency — this is
  // the one blocker they can clear themselves, on the agencies screen.
  'not-reviewed': 'وب‌سایتش هنوز بررسی نشده',
  'website-rejected': 'وب‌سایتش رد شده',
  'already-linked': 'قبلاً متصل شده',
};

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
