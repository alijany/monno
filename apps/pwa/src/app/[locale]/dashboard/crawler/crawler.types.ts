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

export interface CrawlJobsResponse {
  items: CrawlJob[];
  meta: { page: number; limit: number; total: number; pageCount: number };
}

export interface CreateJobDto {
  params?: Record<string, unknown>;
}

/**
 * The two operator questions this screen answers: what is configured and what
 * has run lately. Deployment health is outside the product surface.
 */
export const CRAWLER_TABS = ['websites', 'runs'] as const;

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
