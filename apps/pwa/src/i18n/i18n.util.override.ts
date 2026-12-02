import { API_URL } from '../../constants';
import {
  defaultLocale,
  isLocale,
  localeDetectionEnabled,
  type Locale,
} from './i18n.config';

/**
 * The global language override — the admin escape hatch.
 *
 * Two layers, checked in order, so there is both a runtime toggle and a lever
 * that works when the backend is the thing that is broken:
 *
 *  1. `LOCALE_OVERRIDE` env var — deploy-time, zero runtime cost, no network.
 *     Set it and every visitor gets that language regardless of their browser.
 *     This is the kill switch; it outranks the remote setting.
 *  2. Remote setting from the API — flip the language for all users from the
 *     admin console without a redeploy. Cached, so it is not a per-request
 *     fetch (see `REMOTE_TTL_MS`).
 *
 * When neither is set, every visitor gets `defaultLocale` while
 * `localeDetectionEnabled` is off; otherwise normal negotiation applies.
 */

const REMOTE_TTL_MS = 60_000;

/** Set to a locale (e.g. `en`) to pin every visitor to it. */
function envOverride(): Locale | null {
  const value = process.env.LOCALE_OVERRIDE?.trim();
  return isLocale(value) ? value : null;
}

/**
 * Whether to consult the API for a runtime override at all. Off by default —
 * a boilerplate should not add a network hop to every cold middleware
 * invocation for a feature most deployments will never flip.
 */
function remoteEnabled(): boolean {
  return process.env.LOCALE_OVERRIDE_REMOTE === 'true';
}

type RemoteCache = { value: Locale | null; fetchedAt: number };

// Module scope: survives across requests within a server instance, which is
// what keeps this off the per-request path.
let remoteCache: RemoteCache | null = null;
let inFlight: Promise<Locale | null> | null = null;

/**
 * Absolute URL for the settings endpoint.
 *
 * `API_URL` is relative by default (`/api/v1`) so the browser goes through the
 * reverse proxy. Server-side `fetch` cannot resolve that, so we resolve it
 * against `INTERNAL_API_URL` when set — the container-to-container address,
 * which skips the public round trip — and otherwise against the request origin.
 */
function settingsUrl(origin: string): string {
  const base = process.env.INTERNAL_API_URL?.trim() || API_URL;
  const path = `${base.replace(/\/$/, '')}/settings/locale-override`;
  return path.startsWith('http') ? path : new URL(path, origin).toString();
}

async function fetchRemoteOverride(origin: string): Promise<Locale | null> {
  try {
    const response = await fetch(settingsUrl(origin), {
      // Middleware runs outside the React cache, so revalidation is handled by
      // `remoteCache` above rather than by the Next.js fetch cache.
      cache: 'no-store',
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const value = (body as { locale?: unknown } | null)?.locale;
    return isLocale(value) ? value : null;
  } catch {
    // Never let the override lookup break routing — fall through to
    // negotiation. A language nobody asked for is better than a 500.
    return null;
  }
}

async function remoteOverride(origin: string): Promise<Locale | null> {
  if (!remoteEnabled()) return null;

  const cached = remoteCache;
  if (cached && Date.now() - cached.fetchedAt < REMOTE_TTL_MS) {
    return cached.value;
  }

  // Collapse concurrent misses into one request.
  inFlight ??= fetchRemoteOverride(origin)
    .then((value) => {
      remoteCache = { value, fetchedAt: Date.now() };
      return value;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

/** Resolves the active global override, or `null` to negotiate normally. */
export async function resolveLocaleOverride(
  origin: string
): Promise<Locale | null> {
  return (
    envOverride() ??
    (await remoteOverride(origin)) ??
    (localeDetectionEnabled ? null : defaultLocale)
  );
}

/** Synchronous view of the override, for callers that cannot await. */
export function envLocaleOverride(): Locale | null {
  return envOverride();
}
