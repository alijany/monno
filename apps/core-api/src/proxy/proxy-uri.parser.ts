import { Injectable } from '@nestjs/common';
import { ProxyProtocol } from './proxy.constants';

/** An xray outbound object, exactly as `xray api ado` consumes it. */
export interface XrayOutboundConfig {
  tag: string;
  protocol: string;
  settings: Record<string, unknown>;
  streamSettings: Record<string, unknown>;
}

/** Everything the entity needs from a URI, plus the outbound it becomes. */
export interface ParsedProxyUri {
  protocol: ProxyProtocol;
  remark: string;
  host: string;
  port: number;
  /** The outbound minus its tag — the tag is only known after the row exists. */
  outbound: Omit<XrayOutboundConfig, 'tag'>;
}

export class ProxyUriParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProxyUriParseError';
  }
}

const DEFAULT_PORT = 443;
const DEFAULT_SS_METHOD = 'chacha20-ietf-poly1305';

/**
 * Names are resolved by the upstream, never by the sidecar, matching the
 * `AsIs` domainStrategy and the `socks5h` the API dials with: a locally
 * resolved name would be poisoned by the deployment network's resolver even
 * through a healthy tunnel.
 */
const SOCKOPT = { domainStrategy: 'UseIPv4v6' };

/** IPv6 hostnames arrive bracketed from the URL parser; xray wants them bare. */
function bareHost(hostname: string): string {
  return hostname.startsWith('[') && hostname.endsWith(']')
    ? hostname.slice(1, -1)
    : hostname;
}

/** `%40` in a password is a real character, not a delimiter. */
function decode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function param(url: URL, key: string, fallback = ''): string {
  const value = url.searchParams.get(key);
  return value === null || value === '' ? fallback : value;
}

/** The `#fragment` label, falling back to `host:port` so a row is identifiable. */
function remarkOf(url: URL, fallback: string): string {
  const fragment = decode(url.hash.replace(/^#/, '')).trim();
  return fragment || fallback;
}

function requirePort(raw: string): number {
  if (!raw) return DEFAULT_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ProxyUriParseError(`Port "${raw}" is not a valid TCP port.`);
  }
  return port;
}

/**
 * Turns a subscription URI into the xray outbound the sidecar's API accepts.
 *
 * `ado` consumes ordinary xray JSON and does the protobuf conversion itself
 * (verified 2026-08-29 against Xray 26.3.27), so this only has to produce the
 * same object a hand-written config would contain — no typed message
 * construction to re-verify on every xray upgrade.
 *
 * The conversion rules are ported from the reference implementation kept with
 * the outbound-connectivity work, with one deliberate correction: query values
 * are percent-decoded exactly once. The reference decodes twice, which turns a
 * literal `%2F` inside a WebSocket path into a separator.
 */
@Injectable()
export class ProxyUriParser {
  /**
   * Parse a pasted subscription blob, one URI per line.
   *
   * Every line gets a verdict. A malformed line never removes a valid one from
   * the result, because an operator pasting twenty upstreams should not lose
   * nineteen to one truncated line.
   */
  parseMany(
    text: string,
  ): { line: number; uri: string; parsed?: ParsedProxyUri; error?: string }[] {
    return text
      .split(/\r?\n/)
      .map((raw, index) => ({ line: index + 1, uri: raw.trim() }))
      .filter((entry) => entry.uri.length > 0 && !entry.uri.startsWith('#'))
      .map((entry) => {
        try {
          return { ...entry, parsed: this.parse(entry.uri) };
        } catch (err) {
          return { ...entry, error: (err as Error).message };
        }
      });
  }

  parse(uri: string): ParsedProxyUri {
    if (uri.startsWith('vless://')) return this.parseVless(uri);
    if (uri.startsWith('ss://')) return this.parseShadowsocks(uri);
    if (uri.startsWith('trojan://')) return this.parseTrojan(uri);

    const scheme = uri.split('://')[0]?.slice(0, 16) ?? '';
    throw new ProxyUriParseError(
      `Unsupported scheme "${scheme}" — expected vless://, ss:// or trojan://.`,
    );
  }

  private parseVless(uri: string): ParsedProxyUri {
    const url = this.toUrl(uri);
    const id = decode(url.username);
    if (!id) throw new ProxyUriParseError('VLESS URI has no user id.');

    const host = bareHost(url.hostname);
    if (!host) throw new ProxyUriParseError('VLESS URI has no host.');
    const port = requirePort(url.port);

    const network = param(url, 'type', 'tcp');
    const security = param(url, 'security', 'none');
    const streamSettings: Record<string, unknown> = {
      network,
      security,
      sockopt: SOCKOPT,
    };

    if (security === 'tls') {
      const alpn = param(url, 'alpn');
      streamSettings.tlsSettings = {
        serverName: param(url, 'sni', host),
        fingerprint: param(url, 'fp', 'chrome'),
        alpn: alpn ? alpn.split(',') : ['h2'],
      };
    }

    this.applyTransport(url, network, host, streamSettings);

    return {
      protocol: ProxyProtocol.VLESS,
      remark: remarkOf(url, `${host}:${port}`),
      host,
      port,
      outbound: {
        protocol: 'vless',
        settings: {
          vnext: [
            {
              address: host,
              port,
              users: [{ id, encryption: 'none', flow: param(url, 'flow') }],
            },
          ],
        },
        streamSettings,
      },
    };
  }

  private parseTrojan(uri: string): ParsedProxyUri {
    const url = this.toUrl(uri);
    const password = decode(url.username);
    if (!password) throw new ProxyUriParseError('Trojan URI has no password.');

    const host = bareHost(url.hostname);
    if (!host) throw new ProxyUriParseError('Trojan URI has no host.');
    const port = requirePort(url.port);

    const network = param(url, 'type', 'tcp');
    const security = param(url, 'security', 'tls');
    const streamSettings: Record<string, unknown> = {
      network,
      security,
      sockopt: SOCKOPT,
    };

    if (security === 'tls') {
      streamSettings.tlsSettings = {
        serverName: param(url, 'sni', host),
        fingerprint: param(url, 'fp', 'random'),
      };
    }

    this.applyTransport(url, network, host, streamSettings);

    return {
      protocol: ProxyProtocol.TROJAN,
      remark: remarkOf(url, `${host}:${port}`),
      host,
      port,
      outbound: {
        protocol: 'trojan',
        settings: { servers: [{ address: host, port, password }] },
        streamSettings,
      },
    };
  }

  /**
   * Shadowsocks is parsed by hand rather than through `URL`.
   *
   * Both layouts in the wild are base64 in a position a URL parser would read
   * as structure: `ss://base64(method:password)@host:port` and the older
   * `ss://base64(method:password@host:port)`.
   *
   * Xray 26.x logs a deprecation warning for methods without forward secrecy.
   * These still connect, so the parser accepts them — VLESS is what operator
   * guidance should prefer, and refusing here would only lose upstreams the
   * sidecar can actually use.
   */
  private parseShadowsocks(uri: string): ParsedProxyUri {
    const [beforeFragment, ...fragmentParts] = uri
      .slice('ss://'.length)
      .split('#');
    const remarkRaw = decode(fragmentParts.join('#')).trim();

    const atIndex = beforeFragment.lastIndexOf('@');
    let method: string;
    let password: string;
    let hostPart: string;

    if (atIndex >= 0) {
      const userinfo = beforeFragment.slice(0, atIndex);
      hostPart = beforeFragment.slice(atIndex + 1).split('?')[0];
      const decoded = this.decodeBase64(userinfo);
      if (decoded !== null && decoded.includes(':')) {
        [method, password] = this.splitOnce(decoded, ':');
      } else {
        // Some exporters leave the userinfo in the clear.
        [method, password] = userinfo.includes(':')
          ? this.splitOnce(decode(userinfo), ':')
          : [DEFAULT_SS_METHOD, decode(userinfo)];
      }
    } else {
      const decoded = this.decodeBase64(beforeFragment.split('?')[0]);
      if (decoded === null || !decoded.includes('@')) {
        throw new ProxyUriParseError(
          'Shadowsocks URI is neither base64(method:password)@host:port nor base64(method:password@host:port).',
        );
      }
      const splitAt = decoded.lastIndexOf('@');
      [method, password] = this.splitOnce(decoded.slice(0, splitAt), ':');
      hostPart = decoded.slice(splitAt + 1);
    }

    if (!method || !password) {
      throw new ProxyUriParseError(
        'Shadowsocks URI carries no method/password pair.',
      );
    }

    const separator = hostPart.lastIndexOf(':');
    if (separator < 1) {
      throw new ProxyUriParseError(
        `Shadowsocks host "${hostPart}" has no port.`,
      );
    }
    const host = bareHost(hostPart.slice(0, separator));
    const port = requirePort(hostPart.slice(separator + 1));
    if (!host) throw new ProxyUriParseError('Shadowsocks URI has no host.');

    return {
      protocol: ProxyProtocol.SHADOWSOCKS,
      remark: remarkRaw || `${host}:${port}`,
      host,
      port,
      outbound: {
        protocol: 'shadowsocks',
        settings: { servers: [{ address: host, port, method, password }] },
        streamSettings: { network: 'tcp' },
      },
    };
  }

  /** `xhttp` and `ws` need their own settings block; everything else is bare TCP. */
  private applyTransport(
    url: URL,
    network: string,
    host: string,
    streamSettings: Record<string, unknown>,
  ): void {
    const path = param(url, 'path', '/');
    const transportHost = param(url, 'host', host);

    if (network === 'xhttp') {
      const xhttp: Record<string, unknown> = {
        path,
        mode: param(url, 'mode', 'auto'),
        host: transportHost,
      };
      const extra = param(url, 'extra');
      if (extra) {
        try {
          xhttp.extra = JSON.parse(extra);
        } catch {
          // An unreadable `extra` is not worth losing the upstream over; xray
          // applies its own defaults when the block is absent.
        }
      }
      streamSettings.xhttpSettings = xhttp;
      return;
    }

    if (network === 'ws') {
      streamSettings.wsSettings = { path, headers: { Host: transportHost } };
    }
  }

  private toUrl(uri: string): URL {
    try {
      return new URL(uri);
    } catch {
      throw new ProxyUriParseError('URI is not parseable.');
    }
  }

  private splitOnce(value: string, separator: string): [string, string] {
    const index = value.indexOf(separator);
    return index < 0
      ? [value, '']
      : [value.slice(0, index), value.slice(index + 1)];
  }

  /** Accepts both padded and URL-safe base64; returns null when it is neither. */
  private decodeBase64(value: string): string | null {
    const normalised = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalised.padEnd(
      normalised.length + ((4 - (normalised.length % 4)) % 4),
      '=',
    );

    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(padded)) return null;

    const decoded = Buffer.from(padded, 'base64').toString('utf8');
    // Buffer.from never throws; a wrong guess shows up as replacement chars.
    return decoded.includes('�') ? null : decoded;
  }
}
