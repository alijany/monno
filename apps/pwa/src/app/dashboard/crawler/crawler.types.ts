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
