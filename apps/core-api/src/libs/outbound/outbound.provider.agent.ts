import { Logger } from '@nestjs/common';
import { SocksProxyAgent } from 'socks-proxy-agent';

/**
 * One agent per proxy URL, for the life of the process.
 *
 * Not per request, and not per importing module: the container poller issues up
 * to 15 requests in 30 seconds (`instagram.publish.service.ts`), and a fresh
 * agent each time would throw away the SOCKS handshake and the TLS session
 * every single time. Keyed by URL rather than held in a Nest provider because
 * `OutboundHttpModule.forFeature()` is imported by more than one module and
 * each import would otherwise build its own pool.
 */
const agents = new Map<string, SocksProxyAgent>();

const logger = new Logger('OutboundProxy');

/**
 * The proxy URL with any `user:pass@` userinfo removed.
 *
 * Upstream credentials are the one thing in this URL that must never reach a
 * log line, and this URL is logged at boot and on every classified failure.
 */
export function redactProxyUrl(url: string): string {
  return url.replace(/\/\/[^/@]*@/, '//[redacted]@');
}

/**
 * The shared SOCKS5 agent for `url`, built on first use.
 *
 * `socks5h` is mandatory rather than stylistic: DNS on the deployment network
 * is filtered at the resolver, so a name resolved locally would be poisoned
 * even through a healthy tunnel. `socks5h` defers resolution to the proxy.
 *
 * `timeout` is the *connect* budget — how long the SOCKS handshake to the
 * sidecar may take — not the request budget, which axios owns.
 */
export function getProxyAgent(
  url: string,
  connectTimeoutMs: number,
): SocksProxyAgent {
  const existing = agents.get(url);
  if (existing) return existing;

  const agent = new SocksProxyAgent(url, {
    keepAlive: true,
    timeout: connectTimeoutMs,
  });

  agents.set(url, agent);
  logger.log(
    `Outbound proxy agent ready for ${redactProxyUrl(
      url,
    )} (connect timeout ${connectTimeoutMs}ms)`,
  );

  return agent;
}
