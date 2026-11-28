import { isStorefrontLabel } from '@/config/storefront.config';
import { fetchPublicJson } from '@/libs/api/api.util.server';
import { cache } from 'react';
import {
  PublicStorefront,
  StorefrontTour,
  StorefrontToursResponse,
} from './storefront.types';
import {
  DEFAULT_STOREFRONT_FILTERS,
  storefrontToursPath,
} from './storefront.util';

/**
 * Server-side reads of a partner storefront (E10-4).
 *
 * Server-fetched for the same reason as the public tour page: whether a
 * storefront or one of its tours exists is an HTTP-level answer, and a client
 * fetch could only discover a 404 after hydration under a 200. Filtering
 * then happens in the browser (`storefront.component.browser.tsx`).
 *
 * `null` means the API answered 404; anything else unexpected throws to
 * `error.tsx` (see `fetchPublicJson`).
 */

/** Shared by `generateMetadata` and the page body, so they agree. */
export const getStorefront = cache(
  async (slug: string): Promise<PublicStorefront | null> => {
    if (!isStorefrontLabel(slug)) return null;
    return fetchPublicJson<PublicStorefront>(`/public/storefronts/${slug}`);
  },
);

/**
 * The first, unfiltered page — what the server renders before the client's
 * filters take over, so the initial HTML already lists the tours.
 */
export async function getStorefrontTours(
  slug: string,
  language: string,
): Promise<StorefrontToursResponse | null> {
  return fetchPublicJson<StorefrontToursResponse>(
    storefrontToursPath(slug, language, DEFAULT_STOREFRONT_FILTERS),
  );
}

/** One listed tour of this storefront, or `null` when it is not one. */
export const getStorefrontTour = cache(
  async (slug: string, id: string): Promise<StorefrontTour | null> => {
    // A non-numeric id is a 400 from `ParseIntPipe`; it is still just an
    // address that was never a tour.
    if (!isStorefrontLabel(slug) || !/^\d+$/.test(id)) return null;
    return fetchPublicJson<StorefrontTour>(
      `/public/storefronts/${slug}/tours/${id}`,
    );
  },
);
