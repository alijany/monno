import { fetchPublicJson, serverApiUrl } from '@/libs/api/api.util.server';
import { cache } from 'react';
import { MOCK_TOURS_ENABLED } from './tours.config.mock';
import {
  BookingIntroducer,
  PublicTour,
  PublicTourLanguage,
} from './tours.types';

/**
 * Server-side reads of the public tour surface.
 *
 * The client hooks in `tours.api.ts` still own the browse listing, which is
 * an interactive, filterable, paginated view. The detail page reads here
 * instead because its answer decides an HTTP status: a tour that has left the
 * public whitelist must produce a real 404 before the response streams, and a
 * client fetch can only discover that after hydration under a 200.
 */

/**
 * One tour, or `null` when the public API no longer publishes it (departed,
 * confirmed-removed, or its agency is no longer active).
 *
 * Wrapped in React's `cache` so `generateMetadata` and the page body share a
 * single request: they need the same tour, and two uncached reads could even
 * disagree if a crawl confirmed a removal between them.
 */
export const getPublicTour = cache(
  async (id: string): Promise<PublicTour | null> => {
    // The API's `ParseIntPipe` answers 400 for a non-numeric id, which is not
    // "missing" — screen it here so a junk URL is a plain 404 like any other
    // address that was never a tour.
    if (!/^\d+$/.test(id)) return null;

    // `NODE_ENV` inline so the production bundle drops the import (`tours.api.ts`).
    if (process.env.NODE_ENV !== 'production' && MOCK_TOURS_ENABLED) {
      const { findMockTour } = await import('./tours.mock');
      return findMockTour(id);
    }

    return fetchPublicJson<PublicTour>(`/public/tours/${id}`);
  },
);

/**
 * The partner attribution cookie the API sets on the storefront hand-off
 * (core-api `PARTNER_ATTRIBUTION_COOKIE`). A uuid; anything else is not ours.
 */
export const PARTNER_ATTRIBUTION_COOKIE = 'vv_partner_attr';
const ATTRIBUTION_KEY =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whose storefront sent this traveler to `tourId`, for the booking page
 * (docs/engine/partner-sales.md §Attribution). The cookie is `HttpOnly` on
 * the main host, so only the server can read it: it forwards that one cookie
 * and nothing else. Null on any failure — a missing line of context must
 * never cost the traveler the booking page.
 */
export async function getBookingIntroducer(
  tourId: number,
  attributionKey: string | undefined,
): Promise<BookingIntroducer | null> {
  if (!attributionKey || !ATTRIBUTION_KEY.test(attributionKey)) return null;
  try {
    const response = await fetch(
      serverApiUrl(`/public/partner-attribution/current?tourId=${tourId}`),
      {
        cache: 'no-store',
        headers: {
          accept: 'application/json',
          cookie: `${PARTNER_ATTRIBUTION_COOKIE}=${attributionKey}`,
        },
      },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as {
      partner: BookingIntroducer | null;
    };
    return body.partner ?? null;
  } catch {
    return null;
  }
}

/** One sitemap row: an address, its single language, and when it last changed. */
export interface PublicTourSitemapEntry {
  id: number;
  contentLanguage: PublicTourLanguage;
  updatedAt: string;
}

/**
 * Every tour that currently has a public URL, for the sitemap.
 *
 * Reads the narrow `/public/tours/sitemap` feed rather than the card
 * projection: an index feed should not carry prices, images or agency contact
 * details, and it must apply the same visibility rule the detail page does so
 * membership and existence can never disagree.
 */
export async function getPublicTourSitemap(): Promise<PublicTourSitemapEntry[]> {
  const response = await fetchPublicJson<{
    items: PublicTourSitemapEntry[];
  }>('/public/tours/sitemap');

  return response?.items ?? [];
}
