// ─── Public site origin ────────────────────────────────────────────────────
// The absolute address this deployment is published at. Everything a crawler
// reads out of band — sitemap entries, `robots.txt`, canonical and Open Graph
// URLs — has to name a full origin, and none of those surfaces has a page to
// resolve a relative URL against.

/** The devcontainer's nginx entrypoint — see `.devcontainer/README.md`. */
const DEV_SITE_ORIGIN = 'http://127.0.0.1';

/**
 * Where this deployment lives, as an absolute origin with no trailing slash.
 *
 * Deliberately **not** derived from the request's `Host` header. A canonical
 * or sitemap URL built from a header is whatever the last proxy — or the last
 * caller — claimed it was, which is how a staging hostname or an attacker's
 * `Host` ends up in the index. It is configuration, so it comes from
 * configuration.
 *
 * Read at call time rather than at module scope so the value comes from the
 * running container's environment: the PWA image is built once and deployed
 * per domain, and `PUBLIC_SITE_URL` is a runtime variable (not `NEXT_PUBLIC_*`)
 * precisely so the build does not bake one origin into every deployment.
 *
 * Outside production an unset value falls back to the devcontainer's nginx
 * entrypoint, which is the origin the documented validation flow actually
 * uses. In production it throws instead: a loud failure on `/sitemap.xml` is
 * recoverable, a sitemap full of `http://localhost` URLs submitted to Search
 * Console is not.
 *
 * ⚠️ This is the single-domain contract. The parked
 * `docs/tasks/2026-08-21-localized-domain-routing.md` replaces it with a
 * per-locale hostname map; keeping every consumer behind this one function is
 * what makes that a contained change.
 */
export function publicSiteOrigin(): string {
  const configured = process.env.PUBLIC_SITE_URL?.trim();

  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return url.origin;
      }
    } catch {
      // Falls through to the same handling as an unset value — a malformed
      // origin is not better than a missing one.
    }
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'PUBLIC_SITE_URL is not set to an absolute http(s) origin. Search-facing ' +
        'URLs (sitemap, robots, canonical) cannot be generated without it.',
    );
  }

  return DEV_SITE_ORIGIN;
}


/**
 * Absolute URL for a site-relative path (`/en/tours/12` → `https://…/en/tours/12`).
 * Used wherever a crawler-facing field requires a full URL.
 */
export function absoluteSiteUrl(path: string): string {
  return new URL(path, `${publicSiteOrigin()}/`).toString();
}
