import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'node:child_process';
import { XrayOutboundConfig } from './proxy-uri.parser';
import { PROXY_BALANCER_TAG } from './proxy.constants';

/**
 * The bundled binary, copied into the runtime image from the same pinned xray
 * tag the sidecar runs (`apps/core-api/Dockerfile`). Absolute rather than
 * PATH-resolved so nothing in the environment can point this at another
 * executable.
 */
const XRAY_BINARY = '/usr/local/bin/xray';

const DEFAULT_API_ADDR = 'xray:10085';

/** Generous next to xray's own 3s API timeout; this bounds a hung subprocess. */
const EXEC_TIMEOUT_MS = 15_000;

export interface OutboundTraffic {
  uplinkBytes: number;
  downlinkBytes: number;
}

export class XrayControlError extends Error {
  constructor(verb: string, detail: string) {
    super(`xray api ${verb} failed: ${detail}`);
    this.name = 'XrayControlError';
  }
}

/**
 * The only code in the application that talks to xray.
 *
 * It shells out to the bundled binary rather than speaking gRPC directly,
 * because `ado` accepts ordinary xray JSON and performs the JSON→protobuf
 * conversion itself. Hand-maintaining typed message construction for every
 * protocol and transport is the fragile path — it would have to be re-verified
 * on every xray upgrade, and a mistake there is silent misrouting. The
 * subprocess surface is confined to this class so a native gRPC client later is
 * an internal swap.
 *
 * ⚠️ Xray's API has **no authentication of any kind** — whoever reaches the API
 * port controls routing. Network isolation is the only control: the sidecar
 * stays on the internal `app` network with no published ports and no Traefik
 * route. Never expose `XRAY_API_ADDR` beyond it.
 *
 * ⚠️ The CLI uses Go flag parsing, so **flags must precede positionals**.
 * `api bi -s host meta` reads the configured server; `api bi meta -s host`
 * silently dials the default 127.0.0.1:8080 and reports nothing useful.
 */
@Injectable()
export class XrayControlService {
  private readonly logger = new Logger(XrayControlService.name);
  private readonly apiAddr: string;

  constructor(config: ConfigService) {
    this.apiAddr = (
      config.get<string>('XRAY_API_ADDR') ?? DEFAULT_API_ADDR
    ).trim();
  }

  /** The tags xray is running right now — the observed state a diff needs. */
  async listOutbounds(): Promise<string[]> {
    const raw = await this.run('lso', []);
    const parsed = this.parseJson<{ outbounds?: { tag?: string }[] }>(
      'lso',
      raw,
    );

    return (parsed.outbounds ?? [])
      .map((outbound) => outbound.tag)
      .filter((tag): tag is string => !!tag);
  }

  /**
   * Add outbounds without restarting xray.
   *
   * The configs go in over **stdin**, not a temp file. `ado` accepts the
   * `stdin:` pseudo-path, and using it means a decrypted upstream URI never
   * touches the filesystem — the credential exists only in this process's
   * memory and the pipe.
   */
  async addOutbounds(configs: XrayOutboundConfig[]): Promise<void> {
    if (!configs.length) return;

    await this.run('ado', ['stdin:'], JSON.stringify({ outbounds: configs }));
    this.logger.log(
      `Added ${configs.length} outbound(s): ${configs
        .map((c) => c.tag)
        .join(', ')}`,
    );
  }

  /** Removing an unknown tag succeeds, so this is safe to repeat. */
  async removeOutbounds(tags: string[]): Promise<void> {
    if (!tags.length) return;

    await this.run('rmo', tags);
    this.logger.log(`Removed ${tags.length} outbound(s): ${tags.join(', ')}`);
  }

  /**
   * The balancer's current principle target(s) — the outbound traffic is
   * actually using. With `leastPing` that is exactly one tag, which is why
   * absence of a tag here says nothing about the others' health.
   *
   * With no upstream selected yet — an empty pool, or every upstream still
   * inside the observatory's first probe window — xray answers with a single
   * **empty** tag rather than an empty list (verified 2026-08-29). That is "no
   * selection", not a selection, and passing it on would show the operator a
   * blank row as the live upstream.
   */
  async balancerInfo(): Promise<string[]> {
    const raw = await this.run('bi', ['-json', PROXY_BALANCER_TAG]);
    const parsed = this.parseJson<{
      balancer?: { principleTarget?: { tag?: string[] } };
    }>('bi', raw);

    return (parsed.balancer?.principleTarget?.tag ?? []).filter(
      (tag) => tag.length > 0,
    );
  }

  /**
   * Per-outbound byte counters. Cumulative since the sidecar last started, and
   * a counter that has never moved is reported by xray with no `value` field at
   * all — hence the `?? 0`.
   */
  async outboundStats(): Promise<Map<string, OutboundTraffic>> {
    const raw = await this.run('statsquery', ['-pattern', 'outbound']);
    const parsed = this.parseJson<{
      stat?: { name?: string; value?: number }[];
    }>('statsquery', raw);

    const traffic = new Map<string, OutboundTraffic>();

    for (const stat of parsed.stat ?? []) {
      // outbound>>><tag>>>>traffic>>>uplink|downlink
      const match = /^outbound>>>(.+)>>>traffic>>>(uplink|downlink)$/.exec(
        stat.name ?? '',
      );
      if (!match) continue;

      const [, tag, direction] = match;
      const entry = traffic.get(tag) ?? { uplinkBytes: 0, downlinkBytes: 0 };

      if (direction === 'uplink') entry.uplinkBytes = stat.value ?? 0;
      else entry.downlinkBytes = stat.value ?? 0;

      traffic.set(tag, entry);
    }

    return traffic;
  }

  private run(verb: string, args: string[], stdin?: string): Promise<string> {
    // `-s` before the positionals: Go's flag package stops parsing at the first
    // non-flag argument, so a trailing `-s` would be read as a positional and
    // the command would quietly dial 127.0.0.1:8080 instead.
    const argv = ['api', verb, '-s', this.apiAddr, ...args];

    return new Promise((resolve, reject) => {
      const child = execFile(
        XRAY_BINARY,
        argv,
        { timeout: EXEC_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 },
        (error, stdout, stderr) => {
          if (error) {
            // stdin carries the credential, argv never does, so neither the
            // message nor the args risk leaking an upstream URI.
            reject(
              new XrayControlError(
                verb,
                (stderr || error.message).trim().slice(0, 500),
              ),
            );
            return;
          }
          resolve(stdout);
        },
      );

      if (stdin !== undefined) {
        child.stdin?.end(stdin);
      }
    });
  }

  /**
   * `ado` and `rmo` print a human line (`adding: proxy-3`) before their JSON
   * body, so the payload starts at the first brace rather than at byte zero.
   */
  private parseJson<T>(verb: string, raw: string): T {
    const start = raw.indexOf('{');
    if (start < 0) {
      throw new XrayControlError(verb, 'no JSON in response');
    }

    try {
      return JSON.parse(raw.slice(start)) as T;
    } catch (err) {
      throw new XrayControlError(
        verb,
        `unreadable JSON (${(err as Error).message})`,
      );
    }
  }
}
