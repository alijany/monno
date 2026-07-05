import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

/**
 * Reads the Camoufox container's *true* cgroup CPU/memory from cAdvisor.
 *
 * Why this exists: Camoufox `/health` only reports its Node sidecar memory, not
 * the child Firefox process that actually holds the per-tab cost. cAdvisor reads
 * each container's cgroup, so it's the one place the browser process's real
 * footprint becomes observable — which is what the per-tab-overhead model needs.
 *
 * Config (all optional; absent cAdvisor → stats simply come back undefined):
 *   CADVISOR_BASE_URL        e.g. http://cadvisor:8080
 *   CADVISOR_CAMOFOX_NAME    Camoufox container name as seen by Docker
 *                            (default `${PROJECT_NAME}-camofox`)
 *   CADVISOR_TIMEOUT_MS      per-request timeout (default 4000)
 *
 * cAdvisor's `/api/v1.3/docker/<name>` returns the container's recent `stats`
 * ring buffer; we read the latest point's cumulative CPU (ns) and working-set
 * memory (bytes).
 */
@Injectable()
export class CadvisorClient {
  private readonly logger = new Logger(CadvisorClient.name);
  private readonly baseUrl?: string;
  private readonly containerName: string;
  private readonly timeoutMs: number;
  /** Log an unreachable cAdvisor only once to avoid log spam in the sampler. */
  private warned = false;

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {
    this.baseUrl = this.config
      .get<string>('CADVISOR_BASE_URL')
      ?.replace(/\/+$/, '');
    const project = this.config.get<string>('PROJECT_NAME') ?? 'app';
    this.containerName =
      this.config.get<string>('CADVISOR_CAMOFOX_NAME') ?? `${project}-camofox`;
    const t = Number(this.config.get<string>('CADVISOR_TIMEOUT_MS'));
    this.timeoutMs = Number.isFinite(t) ? t : 4000;
  }

  get configured(): boolean {
    return Boolean(this.baseUrl);
  }

  /**
   * Latest cumulative CPU (microseconds) and working-set memory (bytes) for the
   * Camoufox container, or `undefined` fields when cAdvisor is unavailable.
   */
  async camofoxStats(): Promise<{ cpuUsec?: number; memBytes?: number }> {
    if (!this.baseUrl) return {};
    const url = `${this.baseUrl}/api/v1.3/docker/${encodeURIComponent(
      this.containerName,
    )}`;
    try {
      const res = await firstValueFrom(
        this.http.get(url, { timeout: this.timeoutMs }),
      );
      // Response is keyed by the container's cgroup path; take the first entry.
      const container = Object.values(res.data ?? {})[0] as
        | { stats?: Array<Record<string, any>> }
        | undefined;
      const stats = container?.stats;
      const latest = stats?.[stats.length - 1];
      if (!latest) return {};
      const cpuNs: number | undefined = latest.cpu?.usage?.total;
      const memBytes: number | undefined =
        latest.memory?.working_set ?? latest.memory?.usage;
      return {
        cpuUsec:
          typeof cpuNs === 'number' ? Math.round(cpuNs / 1000) : undefined,
        memBytes,
      };
    } catch (err) {
      if (!this.warned) {
        this.warned = true;
        this.logger.warn(
          `cAdvisor unreachable at ${url}; browser cgroup stats unavailable: ${
            (err as Error)?.message ?? err
          }`,
        );
      }
      return {};
    }
  }
}
