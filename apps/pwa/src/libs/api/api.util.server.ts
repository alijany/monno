import { API_URL } from '../../../constants';
import { publicSiteOrigin } from '@/config/site.config';

/**
 * Server-to-server API access for Server Components and metadata routes.
 *
 * Deliberately separate from `api.util.fetcher.ts`: that one runs in the
 * browser, carries the visitor's JWT and refreshes it on a 401. Nothing here
 * has a session, and nothing here should ever grow one — these callers read
 * the unauthenticated public surface only.
 *
 * The base URL follows the precedent set by the locale-override lookup in
 * `src/i18n/i18n.util.override.ts`: `NEXT_PUBLIC_API_URL` is relative (`/api/v1`)
 * so the *browser* goes through the reverse proxy, which server-side `fetch`
 * cannot resolve. `INTERNAL_API_URL` is the container-to-container address and
 * wins when set; otherwise the relative path is resolved against this
 * deployment's own configured origin rather than a request header.
 */
export function serverApiUrl(path: string): string {
  const base = process.env.INTERNAL_API_URL?.trim() || API_URL;
  const url = `${base.replace(/\/$/, '')}${path}`;
  return url.startsWith('http')
    ? url
    : new URL(url, publicSiteOrigin()).toString();
}

/** Distinguishes "this resource does not exist" from "the API is unwell". */
export class ServerApiError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`Public API request failed: ${status} ${path}`);
    this.name = 'ServerApiError';
  }
}

/**
 * GETs a public endpoint and returns `null` for 404 only.
 *
 * The `null`/throw split is the load-bearing part: a 404 is inventory the
 * platform genuinely no longer publishes and must become a real 404 page,
 * while a 500 or a timeout is *our* fault and must surface as an error. A
 * page that answered "gone" to an unreachable API would tell crawlers to drop
 * live tours during an outage.
 *
 * `cache: 'no-store'` because tour visibility is the thing being rendered: a
 * cached 200 for a confirmed-removed tour is exactly the stale-inventory bug
 * this path exists to close.
 */
export async function fetchPublicJson<T>(path: string): Promise<T | null> {
  const response = await fetch(serverApiUrl(path), {
    cache: 'no-store',
    headers: { accept: 'application/json' },
  });

  if (response.status === 404) return null;
  if (!response.ok) throw new ServerApiError(response.status, path);

  return (await response.json()) as T;
}
