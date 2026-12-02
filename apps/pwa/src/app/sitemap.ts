import { getPublicTourSitemap } from '@/app/[locale]/tours/tours.api.server';
import { absoluteSiteUrl } from '@/config/site.config';
import { defaultLocale, servedLocales } from '@/i18n/i18n.config';
import { getPathname } from '@/i18n/i18n.navigation';
import type { MetadataRoute } from 'next';

/**
 * The sitemap is a statement about what exists right now.
 *
 * Tour entries come from `/public/tours/sitemap`, which applies the same
 * `publicVisibilityWhere()` rule as the listing and the detail page — so a
 * confirmed-removed or departed tour disappears from here on the next request,
 * at the same moment its URL starts answering 404. Membership and existence
 * are one decision, not two that can drift.
 *
 * `force-dynamic` is what makes "next request" true: a cached sitemap would
 * keep advertising inventory the site no longer serves, and would also freeze
 * the site origin resolved at build time into an image deployed per domain.
 */
export const dynamic = 'force-dynamic';

/** Pages that exist in both languages as genuine translations of each other. */
const STATIC_PATHS = ['/', '/about', '/for-agencies', '/for-partners', '/privacy', '/terms', '/data-deletion'] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // A tour in a language no visitor can reach would be a redirect to a 404.
  const tours = (await getPublicTourSitemap()).filter((tour) =>
    servedLocales.includes(tour.contentLanguage),
  );

  const staticEntries: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({
    url: absoluteSiteUrl(getPathname({ href: path, locale: defaultLocale })),
    // Product copy we write and translate, so each URL genuinely has a
    // counterpart in the other language and may claim one.
    alternates: {
      languages: Object.fromEntries(
        servedLocales.map((locale) => [
          locale,
          absoluteSiteUrl(getPathname({ href: path, locale })),
        ]),
      ),
    },
  }));

  const tourEntries: MetadataRoute.Sitemap = tours.map((tour) => ({
    // One entry per tour, at the single URL its language actually exists at.
    // No `alternates`: crawled tour text is never translated, so the other
    // locale's URL is a 404, not an equivalent page
    // (docs/engine/localization.md §"Crawled content").
    url: absoluteSiteUrl(
      getPathname({ href: `/tours/${tour.id}`, locale: tour.contentLanguage }),
    ),
    // The stored update time, never `new Date()` — a sitemap that claims
    // everything changed on every fetch teaches crawlers to ignore the field.
    lastModified: new Date(tour.updatedAt),
  }));

  // Deliberately absent: `/login` and `/dashboard/**` (application surfaces,
  // not acquisition pages), query-string filter states, speculative
  // destination pages, and any tour that no longer passes the visibility rule.
  return [...staticEntries, ...tourEntries];
}
