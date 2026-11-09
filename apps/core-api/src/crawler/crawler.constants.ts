/**
 * Shared enums and constants for the crawler subsystem.
 *
 * These values are intentionally site-agnostic. A "target" is any external
 * website the platform can crawl. Everything below is referenced by entities,
 * DTOs, providers and the dashboard so the lifecycle stays consistent
 * end-to-end.
 */

/** Operational state of a registered crawl target. */
export enum CrawlTargetStatus {
  /** Configured and able to run jobs. */
  READY = 'ready',
  /** A job is currently executing against this target. */
  RUNNING = 'running',
  /** Last operation failed; needs attention. */
  ERROR = 'error',
  /** Registered but missing configuration/credentials to run. */
  NOT_CONFIGURED = 'not_configured',
}

/** Reachability of the target website itself. */
export enum TargetAccessibility {
  ONLINE = 'online',
  OFFLINE = 'offline',
  UNKNOWN = 'unknown',
}

/**
 * Authentication state for a target session. Drives the interactive OTP
 * workflow surfaced in the dashboard.
 */
export enum CrawlerAuthStatus {
  /** No valid session; user must start a login. */
  LOGIN_REQUIRED = 'login_required',
  /** Login started, waiting for the user to submit the OTP code. */
  OTP_PENDING = 'otp_pending',
  /** Authenticated; a usable session is stored. */
  LOGGED_IN = 'logged_in',
  /** Authentication failed. */
  ERROR = 'error',
}

/** Lifecycle of a single crawl job. */
export enum CrawlJobStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELED = 'canceled',
}

/** States that hold a target's single run claim (see `CrawlJobEntity`). */
export const LIVE_CRAWL_JOB_STATUSES = [
  CrawlJobStatus.PENDING,
  CrawlJobStatus.QUEUED,
  CrawlJobStatus.RUNNING,
] as const;

/**
 * Why a `FAILED` run failed. Only the engine's own lifecycle sets these; the
 * free-text `error` keeps the detail. A run with none of them failed the old
 * way (an exception inside the crawl or the sink).
 */
export enum CrawlJobFailureReason {
  /** The crawl or the sink threw. */
  ERROR = 'error',
  /** Its worker stopped renewing ownership (crash, restart, lost Redis lock). */
  INTERRUPTED = 'interrupted',
  /** It passed its execution deadline. */
  TIMED_OUT = 'timed_out',
  /** The queue never accepted it after every dispatch attempt. */
  DISPATCH_FAILED = 'dispatch_failed',
  /** In flight when run ownership was introduced; its outcome is unknown. */
  LEGACY_UNKNOWN = 'legacy_unknown',
}

/**
 * Run-ownership timing (docs/engine/e1-extraction-engine.md §Scheduled-run
 * ownership and recovery). A worker renews its lease every
 * {@link CRAWL_LEASE_RENEW_MS}; a lease not renewed for
 * {@link CRAWL_LEASE_MS} is abandoned. {@link CRAWL_RUN_DEADLINE_MS} bounds a
 * run no matter how faithfully it renews — a source that needs longer must be
 * profiled and configured, not left to run unbounded.
 */
export const CRAWL_LEASE_RENEW_MS = 30_000;
export const CRAWL_LEASE_MS = 120_000;
export const CRAWL_RUN_DEADLINE_MS = 2 * 60 * 60_000;

/**
 * Freshness (docs/engine/e1-extraction-engine.md §Source coverage and tour
 * freshness): evidence is overdue at the second expected schedule occurrence
 * after it, read with the schedule that was in effect when it was taken.
 */
export const CRAWL_FRESHNESS_MISSED_OCCURRENCES = 2;

/** Queue dispatch: total attempts per run, and the minimum gap between them. */
export const CRAWL_DISPATCH_MAX_ATTEMPTS = 3;
export const CRAWL_DISPATCH_RETRY_MS = 60_000;

/** Bull queue name for crawl jobs. */
export const CRAWL_JOBS_QUEUE = 'crawl-jobs';

/** DI token for the browser gateway implementation. */
export const BROWSER_GATEWAY = 'BROWSER_GATEWAY';
