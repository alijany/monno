import { absoluteSiteUrl } from '@/config/site.config';
import type { MetadataRoute } from 'next';

/**
 * `robots.txt` exists here for one reason: to advertise the sitemap at an
 * absolute URL, which the protocol requires.
 *
 * It deliberately does **not** disallow `/dashboard` or `/login`. A
 * `Disallow` controls crawling, not indexing — a disallowed URL can still be
 * indexed from an inbound link, and the crawler is then forbidden from
 * reading the `noindex` that would have kept it out. Keeping application
 * routes out of search is page-level `noindex` work and belongs to E7-7.
 *
 * Dynamic for the same reason as the sitemap: the origin is a runtime setting
 * of the deployment, not a constant baked into the image at build time.
 */
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: absoluteSiteUrl('/sitemap.xml'),
  };
}
