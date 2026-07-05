import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as os from 'os';
import { BrowserGateway } from '../browser/browser-gateway.interface';
import { BROWSER_GATEWAY } from '../crawler.constants';
import { CadvisorClient } from './cadvisor.client';
import { readSelfCgroup } from './cgroup.reader';
import {
  DerivedMetrics,
  JobResourceStats,
  MetricsSnapshot,
  ResourceSample,
} from './resource-metrics.types';

const MB = 1024 * 1024;

/**
 * Continuously samples crawler resource usage so capacity can be modelled from
 * *measured* data rather than estimated.
 *
 * Sampling loop (every `CRAWLER_METRICS_INTERVAL_MS`, default 5s):
 *  - API: cgroup memory.current + cpu.stat, and Node rss/heap/cpuUsage;
 *  - Browser: Camoufox /health (tab/session counts, sidecar mem) and, when
 *    cAdvisor is wired up, the Camoufox container's true cgroup CPU/mem.
 *
 * It keeps the latest sample, a short ring buffer, and derives rate gauges
 * (CPU cores from Δusage_usec, per-tab overhead) for GET /crawler/metrics.
 *
 * For per-job accounting, {@link beginJob} returns a token; {@link endJob}
 * turns it into a {@link JobResourceStats} the processor persists on the job —
 * this is the "cost per crawl" half of the model.
 */
@Injectable()
export class ResourceMetricsService implements OnModuleDestroy {
  private readonly logger = new Logger(ResourceMetricsService.name);
  private readonly intervalMs: number;
  private readonly bufferSize: number;

  private timer?: NodeJS.Timeout;
  private latest?: ResourceSample;
  private previous?: ResourceSample;
  private readonly ring: ResourceSample[] = [];

  constructor(
    @Inject(BROWSER_GATEWAY) private readonly browser: BrowserGateway,
    private readonly cadvisor: CadvisorClient,
    private readonly config: ConfigService,
  ) {
    const i = Number(this.config.get<string>('CRAWLER_METRICS_INTERVAL_MS'));
    this.intervalMs = Number.isFinite(i) && i >= 1000 ? i : 5000;
    const b = Number(this.config.get<string>('CRAWLER_METRICS_BUFFER'));
    this.bufferSize = Number.isFinite(b) && b > 0 ? b : 240; // ~20min @5s
  }

  /**
   * Started explicitly (not via OnModuleInit) so the bootstrap/registration
   * sequence stays in control of when sampling begins. The processor also kicks
   * a sample at job edges for sharper per-job numbers.
   */
  start(): void {
    if (this.timer) return;
    // Prime cpuUsage's internal baseline so the first delta is meaningful.
    process.cpuUsage();
    this.timer = setInterval(() => {
      void this.sampleOnce().catch((err) =>
        this.logger.debug(`metrics sample failed: ${err?.message ?? err}`),
      );
    }, this.intervalMs);
    // Don't keep the event loop alive for metrics alone.
    this.timer.unref?.();
    this.logger.log(
      `Resource metrics sampling every ${this.intervalMs}ms ` +
        `(cAdvisor ${this.cadvisor.configured ? 'on' : 'off'}).`,
    );
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Take one sample from all sources and update latest/previous/ring. */
  async sampleOnce(): Promise<ResourceSample> {
    const [cgroup, health, camofox] = await Promise.all([
      readSelfCgroup(),
      this.browser.health().catch(() => ({ available: false } as any)),
      this.cadvisor.camofoxStats(),
    ]);

    const cpu = process.cpuUsage();
    const mem = process.memoryUsage();

    const sample: ResourceSample = {
      at: Date.now(),
      api: {
        cgroupMemBytes: cgroup.memCurrentBytes,
        cgroupMemLimitBytes: cgroup.memMaxBytes,
        cgroupCpuUsageUsec: cgroup.cpuUsageUsec,
        nodeRssBytes: mem.rss,
        nodeHeapUsedBytes: mem.heapUsed,
        nodeCpuUsec: cpu.user + cpu.system,
      },
      browser: {
        available: health.available ?? false,
        browserRunning: (health as any).browserRunning,
        activeTabs: health.activeTabs,
        activeSessions: health.activeSessions,
        sidecarRssMb: (health as any).memory?.rssMb,
        containerMemBytes: camofox.memBytes,
        containerCpuUsec: camofox.cpuUsec,
      },
    };

    this.previous = this.latest;
    this.latest = sample;
    this.ring.push(sample);
    if (this.ring.length > this.bufferSize) this.ring.shift();
    return sample;
  }

  /** Latest live snapshot + derived gauges for the metrics endpoint. */
  async snapshot(): Promise<MetricsSnapshot> {
    if (!this.latest) await this.sampleOnce();
    const sample = this.latest!;
    return {
      sample,
      derived: this.derive(this.previous, sample),
      host: {
        cpuCount: os.cpus().length,
        totalMemMb: Math.round(os.totalmem() / MB),
      },
    };
  }

  /** Recent raw samples (for charting concurrency sweeps). */
  history(): ResourceSample[] {
    return [...this.ring];
  }

  /**
   * Derive rate gauges from two samples. CPU "cores" = Δcpu_usec / Δwall_usec
   * (1.0 == one core fully busy for the window). Per-tab overhead divides the
   * browser container memory by the live tab count — coarse, but it's a measured
   * number that tightens as concurrency sweeps accumulate.
   */
  private derive(
    prev: ResourceSample | undefined,
    cur: ResourceSample,
  ): DerivedMetrics {
    const windowMs = prev ? cur.at - prev.at : 0;
    const windowUsec = windowMs * 1000;

    const cores = (prevUsec?: number, curUsec?: number): number | undefined => {
      if (!prev || prevUsec == null || curUsec == null || windowUsec <= 0)
        return undefined;
      const d = curUsec - prevUsec;
      return d >= 0 ? Number((d / windowUsec).toFixed(3)) : undefined;
    };

    const apiCpuCores = cores(
      prev?.api.cgroupCpuUsageUsec ?? prev?.api.nodeCpuUsec,
      cur.api.cgroupCpuUsageUsec ?? cur.api.nodeCpuUsec,
    );
    const browserCpuCores = cores(
      prev?.browser.containerCpuUsec,
      cur.browser.containerCpuUsec,
    );

    const apiMemMb = cur.api.cgroupMemBytes
      ? Math.round(cur.api.cgroupMemBytes / MB)
      : Math.round(cur.api.nodeRssBytes / MB);
    const browserMemMb = cur.browser.containerMemBytes
      ? Math.round(cur.browser.containerMemBytes / MB)
      : undefined;

    const activeTabs = cur.browser.activeTabs;
    const memMbPerTab =
      browserMemMb != null && activeTabs && activeTabs > 0
        ? Number((browserMemMb / activeTabs).toFixed(1))
        : undefined;
    const cpuCoresPerTab =
      browserCpuCores != null && activeTabs && activeTabs > 0
        ? Number((browserCpuCores / activeTabs).toFixed(3))
        : undefined;

    return {
      windowMs,
      apiCpuCores,
      browserCpuCores,
      apiMemMb,
      browserMemMb,
      activeTabs,
      memMbPerTab,
      cpuCoresPerTab,
    };
  }

  // --- per-job accounting -------------------------------------------------

  /** Open an accounting window for a job. Pair with {@link endJob}. */
  beginJob(): JobAccountingToken {
    return {
      startAt: Date.now(),
      startCpu: process.cpuUsage(),
      peakApiMemMb: this.currentApiMemMb(),
      peakBrowserMemMb: this.currentBrowserMemMb(),
      peakActiveTabs: this.latest?.browser.activeTabs ?? 0,
    };
  }

  /** Call periodically during a job (e.g. from the processor loop) to track peaks. */
  observePeaks(token: JobAccountingToken): void {
    const apiMem = this.currentApiMemMb();
    if (apiMem != null)
      token.peakApiMemMb = Math.max(token.peakApiMemMb ?? 0, apiMem);
    const browserMem = this.currentBrowserMemMb();
    if (browserMem != null)
      token.peakBrowserMemMb = Math.max(
        token.peakBrowserMemMb ?? 0,
        browserMem,
      );
    const tabs = this.latest?.browser.activeTabs;
    if (tabs != null)
      token.peakActiveTabs = Math.max(token.peakActiveTabs ?? 0, tabs);
  }

  /** Close the window and compute the per-job stats to persist. */
  endJob(token: JobAccountingToken, items: number): JobResourceStats {
    const wallMs = Date.now() - token.startAt;
    const cpu = process.cpuUsage(token.startCpu);
    const apiCpuMs = (cpu.user + cpu.system) / 1000;
    const wallMin = wallMs / 60000;
    return {
      wallMs,
      apiCpuMs: Number(apiCpuMs.toFixed(1)),
      peakApiMemMb: token.peakApiMemMb,
      peakBrowserMemMb: token.peakBrowserMemMb,
      peakActiveTabs: token.peakActiveTabs,
      items,
      itemsPerMinute:
        wallMin > 0 ? Number((items / wallMin).toFixed(2)) : undefined,
      apiCpuSecPerItem:
        items > 0 ? Number((apiCpuMs / 1000 / items).toFixed(3)) : undefined,
    };
  }

  private currentApiMemMb(): number | undefined {
    const b = this.latest?.api.cgroupMemBytes ?? this.latest?.api.nodeRssBytes;
    return b ? Math.round(b / MB) : undefined;
  }

  private currentBrowserMemMb(): number | undefined {
    const b = this.latest?.browser.containerMemBytes;
    return b ? Math.round(b / MB) : undefined;
  }
}

/** Opaque accounting token returned by {@link ResourceMetricsService.beginJob}. */
export interface JobAccountingToken {
  startAt: number;
  startCpu: NodeJS.CpuUsage;
  peakApiMemMb?: number;
  peakBrowserMemMb?: number;
  peakActiveTabs?: number;
}
