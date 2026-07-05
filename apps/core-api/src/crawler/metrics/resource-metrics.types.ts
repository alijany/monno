/**
 * Types for the crawler resource-metrics subsystem.
 *
 * The goal is a *data-driven* capacity model for the browser-based crawler:
 * measure (not assume) how much CPU/RAM a crawl consumes, how much overhead each
 * browser tab adds, and how usage scales with concurrency. Everything here is a
 * plain, serializable snapshot so it can be returned over HTTP and persisted on
 * a job.
 *
 * Process topology this models:
 *  - the **API** container runs the NestJS process + Bull worker;
 *  - **Camoufox** runs in a *separate* container — its `/health` reports only the
 *    Node *sidecar* memory and tab/session counts, NOT the child Firefox process;
 *  - the real browser CPU/RAM therefore has to come from the Camoufox container's
 *    **cgroup** (scraped via cAdvisor), not from `/health`.
 *
 * So a full picture needs three sources, captured side-by-side:
 *  1. {@link ApiResourceSample}      — this container (cgroup + Node process)
 *  2. {@link BrowserResourceSample}  — Camoufox `/health` + (optional) cgroup
 *  3. derived gauges                  — per-tab overhead, cores/job, throughput
 */

/** Resource usage of the API container (NestJS + Bull worker). */
export interface ApiResourceSample {
  /** cgroup v2 memory.current, bytes (whole container). undefined if unreadable. */
  cgroupMemBytes?: number;
  /** cgroup v2 memory.max, bytes; null when unlimited ("max"). */
  cgroupMemLimitBytes?: number | null;
  /** Cumulative cgroup CPU time, microseconds (cpu.stat usage_usec). */
  cgroupCpuUsageUsec?: number;
  /** Node process RSS, bytes. */
  nodeRssBytes: number;
  /** Node V8 heap used, bytes. */
  nodeHeapUsedBytes: number;
  /** Cumulative Node CPU time (user+system), microseconds. */
  nodeCpuUsec: number;
}

/** Resource usage of the Camoufox browser container/sidecar. */
export interface BrowserResourceSample {
  /** /health reachable and ok. */
  available: boolean;
  /** Whether a Firefox process is actually up. */
  browserRunning?: boolean;
  /** Tabs currently open (the unit of crawl concurrency). */
  activeTabs?: number;
  /** Distinct sessions/profiles loaded. */
  activeSessions?: number;
  /** Sidecar (Node) RSS reported by /health, MB — NOT the Firefox process. */
  sidecarRssMb?: number;
  /**
   * True container memory of the Camoufox container, bytes, from its cgroup
   * (scraped via cAdvisor). This DOES include the Firefox process. undefined
   * when cAdvisor is not wired up.
   */
  containerMemBytes?: number;
  /** Cumulative CPU time of the Camoufox container, microseconds (from cAdvisor). */
  containerCpuUsec?: number;
}

/** One point-in-time sample across all sources. */
export interface ResourceSample {
  /** ms since epoch. */
  at: number;
  api: ApiResourceSample;
  browser: BrowserResourceSample;
}

/**
 * Rates/gauges derived from two consecutive samples (Δusage / Δtime). These are
 * the numbers the capacity model is built from.
 */
export interface DerivedMetrics {
  /** Window length, ms. */
  windowMs: number;
  /** API CPU usage over the window, in cores (1.0 = one full core). */
  apiCpuCores?: number;
  /** Camoufox container CPU usage over the window, in cores. */
  browserCpuCores?: number;
  /** API container memory, MB (instantaneous). */
  apiMemMb?: number;
  /** Camoufox container memory, MB (instantaneous; needs cAdvisor). */
  browserMemMb?: number;
  /** Tabs open at sample time (concurrency level). */
  activeTabs?: number;
  /**
   * Estimated memory overhead per open tab, MB. Computed as
   * browserMemMb / activeTabs when tabs > 0 (baseline-subtracted by the
   * caller-supplied idle baseline when available). Coarse but observable.
   */
  memMbPerTab?: number;
  /** Estimated browser CPU cores per open tab. */
  cpuCoresPerTab?: number;
}

/** Per-job resource accounting, persisted onto CrawlJobEntity.stats.resource. */
export interface JobResourceStats {
  /** Wall-clock duration of the crawl, ms. */
  wallMs: number;
  /** API-side CPU consumed by this job (Node cpuUsage delta), ms. */
  apiCpuMs: number;
  /** Peak API container memory observed during the job, MB. */
  peakApiMemMb?: number;
  /** Peak Camoufox container memory observed during the job, MB (needs cAdvisor). */
  peakBrowserMemMb?: number;
  /** Peak concurrent tabs observed during the job. */
  peakActiveTabs?: number;
  /** Items produced by the job — the throughput numerator. */
  items?: number;
  /** Derived: items per minute over the job's wall time. */
  itemsPerMinute?: number;
  /** Derived: API CPU-seconds per item. */
  apiCpuSecPerItem?: number;
}

/** Live snapshot returned by GET /crawler/metrics. */
export interface MetricsSnapshot {
  sample: ResourceSample;
  derived: DerivedMetrics;
  /** Host info for context. */
  host: { cpuCount: number; totalMemMb: number };
}
