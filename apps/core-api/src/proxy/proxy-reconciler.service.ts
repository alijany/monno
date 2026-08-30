import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { ProxyUpstreamEntity } from './proxy-upstream.entity';
import { ProxyUpstreamService } from './proxy-upstream.service';
import {
  PROXY_RECONCILE_INTERVAL_MS,
  PROXY_TAG_PREFIX,
} from './proxy.constants';
import { XrayControlService } from './xray-control.service';

export interface ReconcileReport {
  added: string[];
  removed: string[];
  unchanged: number;
  selected: string[];
  error?: string;
}

/**
 * Makes xray's running outbound set match the database.
 *
 * This is load-bearing, not defensive. Outbounds added over the API do **not**
 * survive an xray restart — verified 2026-08-29: after `docker restart`, `lso`
 * returned only the tags from the bootstrap config. Without this loop the
 * upstreams an operator imported are silently gone the first time the sidecar
 * is recycled, and every proxied request fails closed against the blackhole.
 *
 * The diff deliberately leaves matching tags alone. Re-adding a healthy
 * outbound would tear down its live connections for no gain, and the balancer
 * selects purely by the `proxy-` prefix, so an added tag joins the pool with no
 * routing change at all.
 */
@Injectable()
export class ProxyReconcilerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ProxyReconcilerService.name);

  /**
   * Serialises the interval, the bootstrap pass and every post-mutation call
   * onto one chain. Two overlapping passes read the same `lso` and would both
   * decide to add the same tag.
   */
  private inFlight: Promise<ReconcileReport> | null = null;

  /**
   * The last failure already reported. Most deployments run with no sidecar at
   * all (`OUTBOUND_PROXY_MODE=off` is the default), where every tick fails the
   * same way — logging that once a minute forever would bury everything else in
   * a developer's log. A new reason, or a recovery, still speaks up.
   */
  private lastFailure: string | null = null;

  constructor(
    // Required by @CreateRequestContext: this runs outside the HTTP lifecycle.
    private readonly orm: MikroORM,
    private readonly upstreams: ProxyUpstreamService,
    private readonly xray: XrayControlService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.reconcile();
  }

  @Interval(PROXY_RECONCILE_INTERVAL_MS)
  async tick(): Promise<void> {
    await this.reconcile();
  }

  /**
   * Never rejects. A reconcile failure means the sidecar is unreachable, which
   * is a normal state on a host with no proxy configured at all — it must not
   * take down the interval, a mutation's HTTP response, or bootstrap.
   */
  reconcile(): Promise<ReconcileReport> {
    if (this.inFlight) return this.inFlight;

    this.inFlight = this.runReconcile().finally(() => {
      this.inFlight = null;
    });

    return this.inFlight;
  }

  @CreateRequestContext()
  private async runReconcile(): Promise<ReconcileReport> {
    const report: ReconcileReport = {
      added: [],
      removed: [],
      unchanged: 0,
      selected: [],
    };

    try {
      const desired = await this.upstreams.enabledState();
      const running = new Set(
        (await this.xray.listOutbounds()).filter((tag) =>
          tag.startsWith(PROXY_TAG_PREFIX),
        ),
      );

      const missing = [...desired.outbounds.entries()]
        .filter(([tag]) => !running.has(tag))
        .map(([, config]) => config);

      // Removal is decided against `tags`, not `outbounds`: a row we could not
      // rebuild this cycle is still wanted, and pulling its live outbound over
      // a transient credential problem is the outage this loop exists to stop.
      const stale = [...running].filter((tag) => !desired.tags.has(tag));

      if (missing.length) await this.xray.addOutbounds(missing);
      if (stale.length) await this.xray.removeOutbounds(stale);

      report.added = missing.map((config) => config.tag);
      report.removed = stale;
      report.unchanged = desired.tags.size - missing.length;

      report.selected = await this.recordSelection();
      await this.recordTraffic();
      if (this.lastFailure) {
        this.logger.log('Reconcile recovered; xray is reachable again.');
        this.lastFailure = null;
      }
    } catch (err) {
      report.error = (err as Error).message;

      if (this.lastFailure !== report.error) {
        this.logger.warn(`Reconcile skipped: ${report.error}`);
        this.lastFailure = report.error;
      }
    }

    return report;
  }

  /**
   * Stamp `lastSelectedAt` on whichever tag the balancer is currently using.
   *
   * A liveness hint only. With `leastPing` exactly one tag is ever the
   * principle target, so a stale timestamp on the others means nothing — which
   * is precisely why no `alive` field is synthesised from it.
   */
  private async recordSelection(): Promise<string[]> {
    const selected = await this.xray.balancerInfo();
    if (!selected.length) return [];

    const [rows] = await this.upstreams.findAll({ tag: { $in: selected } });
    const now = new Date();
    for (const row of rows) row.lastSelectedAt = now;
    if (rows.length) await this.upstreams.persistAndFlush(rows);

    return selected;
  }

  /** Snapshot the per-outbound byte counters onto their rows. */
  private async recordTraffic(): Promise<void> {
    const traffic = await this.xray.outboundStats();
    if (!traffic.size) return;

    const [rows] = await this.upstreams.findAll({
      tag: { $in: [...traffic.keys()] },
    });

    const now = new Date();
    const changed: ProxyUpstreamEntity[] = [];

    for (const row of rows) {
      const stat = traffic.get(row.tag);
      if (!stat) continue;

      row.uplinkBytes = stat.uplinkBytes;
      row.downlinkBytes = stat.downlinkBytes;
      row.statsAt = now;
      changed.push(row);
    }

    if (changed.length) await this.upstreams.persistAndFlush(changed);
  }
}
