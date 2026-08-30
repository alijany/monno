import { Logger } from '@nestjs/common';
import { AxiosInstance } from 'axios';
import {
  OutboundPhase,
  OutboundTransportError,
} from './outbound.error.transport';

/**
 * Node error codes that can only be raised **before** any request byte is
 * written: name resolution, the TCP connect, and the TLS handshake.
 *
 * `ECONNRESET` is deliberately absent. A reset can happen either side of the
 * write, and this list is the one that permits a retry — see
 * {@link OutboundTransportError} on why every ambiguity resolves to `inflight`.
 */
const CONNECT_CODES = new Set([
  // DNS
  'ENOTFOUND',
  'EAI_AGAIN',
  // TCP
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'EHOSTDOWN',
  'ENETUNREACH',
  'ENETDOWN',
  'ETIMEDOUT',
  'EADDRNOTAVAIL',
  // TLS handshake — the request is written only once the tunnel is up
  'EPROTO',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'CERT_HAS_EXPIRED',
]);

/**
 * The codes above do not always arrive *as* codes.
 *
 * Measured 2026-08-29: a refused SOCKS port reaches axios as a bare `Error`
 * with `code === undefined` and the message `connect ECONNREFUSED <addr>`,
 * because the agent's connect rejection propagates before axios can wrap it.
 * Reading the code back out of Node's own message is what keeps a dead sidecar
 * classified as `connect` instead of falling through to `inflight`.
 */
const CONNECT_IN_MESSAGE = /\bconnect (E[A-Z0-9_]+)\b/;

/**
 * Node's message when TLS never completed. Decisive on its own, and it has to
 * be: xray answers the SOCKS handshake and *then* blackholes the tunnel when no
 * upstream is healthy, so this arrives as `ECONNRESET` — a code that is
 * otherwise ambiguous. Measured 2026-08-29 against the committed template with
 * an empty balancer pool, which is also the state during the observatory
 * warm-up window after an upstream is added.
 *
 * "before secure TLS connection was established" means the handshake did not
 * finish, so not one request byte was written. That is `connect` by definition,
 * whatever the code says — and it is the difference between a due post being
 * returned to its slot and being burned as a permanent failure.
 */
const TLS_NOT_ESTABLISHED = /before secure TLS connection was established/i;

/**
 * A failure raised by the SOCKS library itself. The `socks` package reports
 * these as plain messages ("Socks5 proxy rejected connection", "Proxy
 * connection timed out") rather than codes, and every one of them means the
 * tunnel never opened — so nothing reached the remote.
 */
const SOCKS_MESSAGE = /socks|proxy connection timed out/i;

/** Codes from the error and everything it wraps; axios nests the real one. */
function codesOf(err: unknown): string[] {
  const found: string[] = [];
  let current = err as { code?: unknown; cause?: unknown } | undefined;

  for (let depth = 0; current && depth < 5; depth++) {
    if (typeof current.code === 'string') found.push(current.code);
    current = current.cause as typeof current;
  }

  return found;
}

function classifyPhase(err: unknown): OutboundPhase {
  const message = (err as Error)?.message ?? '';

  if (codesOf(err).some((code) => CONNECT_CODES.has(code))) return 'connect';

  const inMessage = CONNECT_IN_MESSAGE.exec(message)?.[1];
  if (inMessage && CONNECT_CODES.has(inMessage)) return 'connect';

  if (TLS_NOT_ESTABLISHED.test(message)) return 'connect';
  if (SOCKS_MESSAGE.test(message)) return 'connect';

  // Everything else the remote may have seen: axios' own `ECONNABORTED`
  // timeout fires after the request was written, and a bare reset is unknowable.
  return 'inflight';
}

/**
 * Attach the classifying response interceptor to an axios instance.
 *
 * It classifies and nothing else — no retry loop, no fallback, no direct dial.
 * There is one endpoint and upstream rotation is xray's job, and a silent
 * direct fallback is precisely the origin-IP leak this transport exists to
 * prevent.
 *
 * When `err.response` exists the remote answered, so the error passes through
 * untouched: `InstagramPublishError`'s stage mapping and the messaging
 * service's `status >= 500` rule both depend on seeing the original.
 */
export function installOutboundInterceptor(
  instance: AxiosInstance,
  label: string,
): void {
  const logger = new Logger('OutboundProxy');

  instance.interceptors.response.use(undefined, (err: unknown) => {
    if ((err as { response?: unknown })?.response) {
      return Promise.reject(err);
    }

    const phase = classifyPhase(err);
    const code = codesOf(err)[0];
    const message = (err as Error)?.message ?? String(err);

    logger.warn(
      `Outbound ${phase} failure via ${label}: ${message}${
        code ? ` (${code})` : ''
      }`,
    );

    return Promise.reject(
      new OutboundTransportError(
        phase,
        `Outbound request failed before a response (${phase}): ${message}`,
        code,
      ),
    );
  });
}
