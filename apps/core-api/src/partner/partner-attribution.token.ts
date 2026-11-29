import { createHmac, timingSafeEqual } from 'crypto';

/**
 * The signed hand-off from a partner storefront to Veravoy (E10-5,
 * docs/engine/partner-sales.md §Attribution).
 *
 * `base64url(payload).base64url(HMAC-SHA256(secret, payload))`, where the MAC
 * is over the encoded payload segment exactly as it travels. It only has to
 * survive the hop from `{slug}.veravoy.com` to the main host, so its lifetime
 * is short and unrelated to the attribution window the claim then starts.
 */

/** How long a storefront action link stays claimable. */
export const HANDOFF_TOKEN_TTL_SECONDS = 24 * 60 * 60;

/** Tolerated clock difference for an `iat` slightly in the future. */
const CLOCK_SKEW_SECONDS = 60;

/** `PARTNER_ATTRIBUTION_SECRET` must have at least this many characters. */
export const ATTRIBUTION_SECRET_MIN_LENGTH = 32;

export interface HandoffPayload {
  /** Partner id. */
  p: number;
  /** Partner offer id. */
  o: number;
  /** Issued at, in Unix seconds. */
  iat: number;
}

/**
 * `invalid`: not a token, or not signed by us — the payload cannot be trusted
 * at all. `expired`: genuinely ours but too old, so its tour can still be used
 * as the place to send the traveler.
 */
export type HandoffVerification =
  | { status: 'valid'; payload: HandoffPayload }
  | { status: 'expired'; payload: HandoffPayload }
  | { status: 'invalid' };

function mac(secret: string, segment: string): string {
  return createHmac('sha256', secret).update(segment).digest('base64url');
}

export function signHandoffToken(
  secret: string,
  payload: HandoffPayload,
): string {
  const segment = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${segment}.${mac(secret, segment)}`;
}

const isPositiveInt = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;

export function verifyHandoffToken(
  secret: string,
  token: unknown,
  nowSeconds: number,
): HandoffVerification {
  if (typeof token !== 'string') return { status: 'invalid' };
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { status: 'invalid' };
  }
  const [segment, signature] = parts;

  // Constant-time, and length-guarded because timingSafeEqual throws rather
  // than returning false when the buffers differ in size.
  const received = Buffer.from(signature);
  const computed = Buffer.from(mac(secret, segment));
  if (
    received.length !== computed.length ||
    !timingSafeEqual(received, computed)
  ) {
    return { status: 'invalid' };
  }

  let payload: Partial<HandoffPayload>;
  try {
    payload = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
  } catch {
    return { status: 'invalid' };
  }
  if (
    !payload ||
    !isPositiveInt(payload.p) ||
    !isPositiveInt(payload.o) ||
    !Number.isSafeInteger(payload.iat)
  ) {
    return { status: 'invalid' };
  }
  const verified = { p: payload.p, o: payload.o, iat: payload.iat as number };

  if (verified.iat > nowSeconds + CLOCK_SKEW_SECONDS) {
    return { status: 'invalid' };
  }
  if (nowSeconds - verified.iat > HANDOFF_TOKEN_TTL_SECONDS) {
    return { status: 'expired', payload: verified };
  }
  return { status: 'valid', payload: verified };
}

/** The first-party cookie on the main host that names the current claim. */
export const PARTNER_ATTRIBUTION_COOKIE = 'vv_partner_attr';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isAttributionKey = (value: unknown): value is string =>
  typeof value === 'string' && UUID_PATTERN.test(value);

/**
 * The attribution id in a request's `vv_partner_attr` cookie, or undefined.
 * For checkout (brief 033), so no caller reparses the Cookie header. Anything
 * that is not a well-formed id is treated as absent.
 */
export function readPartnerAttributionCookie(request: {
  headers: { cookie?: string | string[] };
}): string | undefined {
  const header = request.headers.cookie;
  const raw = Array.isArray(header) ? header.join('; ') : header;
  if (!raw) return undefined;
  for (const pair of raw.split(';')) {
    const index = pair.indexOf('=');
    if (index < 0) continue;
    if (pair.slice(0, index).trim() !== PARTNER_ATTRIBUTION_COOKIE) continue;
    const value = pair.slice(index + 1).trim();
    return isAttributionKey(value) ? value : undefined;
  }
  return undefined;
}
