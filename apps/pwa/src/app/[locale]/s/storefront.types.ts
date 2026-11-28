import type { PublicTour } from '../tours/tours.types';

/**
 * A partner storefront as the public API returns it (E10-4) — mirrors the
 * backend's `PublicStorefront`. No owner, review or earnings data exists here.
 */
export interface PublicStorefront {
  slug: string;
  displayName: string;
  bio?: string;
  channels: { type: string; url: string }[];
}

/**
 * A tour on a storefront: the public tour shape with the agency's phone,
 * Instagram handle and website already removed by the API. Typed as
 * `PublicTour` so the tour card and detail render it unchanged; the absent
 * fields are optional there.
 */
export type StorefrontTour = PublicTour;

export interface StorefrontOrigin {
  cityId: number;
  nameEn: string;
  nameFa?: string;
}

export interface StorefrontToursResponse {
  items: StorefrontTour[];
  total: number;
  origins: StorefrontOrigin[];
}

export type StorefrontDepartureWindow = 'any' | 'month' | 'quarter';

/** The filters a storefront visitor sets. */
export interface StorefrontFilters {
  /**
   * Upper departure bound as an ISO instant, fixed when the visitor picks a
   * window — never recomputed per render, or the request key would change on
   * every render and refetch forever.
   */
  departureTo?: string;
  origin?: number;
  priceMin?: number;
  priceMax?: number;
  page: number;
}

export const STOREFRONT_PAGE_SIZE = 12;
