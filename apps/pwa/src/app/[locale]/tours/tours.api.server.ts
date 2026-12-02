import { fetchPublicJson } from '@/libs/api/api.util.server';
import { cache } from 'react';
import { MOCK_TOURS_ENABLED } from './tours.config.mock';
import { PublicTour, PublicTourLanguage } from './tours.types';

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
