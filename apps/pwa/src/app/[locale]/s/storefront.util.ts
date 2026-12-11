import { storefrontOrigin } from '@/config/storefront.config';
import { defaultLocale } from '@/i18n/i18n.config';
import {
  STOREFRONT_PAGE_SIZE,
  StorefrontDepartureWindow,
  StorefrontFilters,
  StorefrontPriceBounds,
  StorefrontPriceRange,
} from './storefront.types';

/**
 * Pure helpers shared by the storefront's server page and its client browser.
 * Kept out of the `'use client'` components so the server can call them:
 * functions exported from a client module are client references there.
 */

export const STOREFRONT_WINDOWS: StorefrontDepartureWindow[] = [
  'any',
  'month',
  'quarter',
];

export const DEFAULT_STOREFRONT_FILTERS: StorefrontFilters = { page: 1 };

/** Rounded to two significant digits, so a band edge reads as a round price. */
function roundPrice(value: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1);
  return Math.round(value / step) * step;
}

/**
 * Three price bands over the listing's real span — cheaper, middle, dearer —
 * with round edges at its thirds. None when the span is too narrow for three
 * distinct bands: a single price, or prices that round onto each other.
 */
export function priceBands(
  range: StorefrontPriceRange | null,
): StorefrontPriceBounds[] {
  if (!range) return [];
  const third = (range.max - range.min) / 3;
  const low = roundPrice(range.min + third);
  const high = roundPrice(range.min + 2 * third);
  if (!(range.min < low && low < high && high < range.max)) return [];
  return [{ max: low }, { min: low, max: high }, { min: high }];
}

export function hasActiveFilters(filters: StorefrontFilters): boolean {
  return (
    filters.departureTo != null ||
    filters.origin != null ||
    filters.priceMin != null ||
    filters.priceMax != null
  );
}

/**
 * Only an upper bound, like the main directory's departure windows: the API
 * already hides departed tours, and an open lower bound keeps "leaving next
 * week" in the results.
 */
export function departureToFor(
  when: StorefrontDepartureWindow,
): string | undefined {
  if (when === 'any') return undefined;
  const until = new Date();
  until.setDate(until.getDate() + (when === 'month' ? 30 : 90));
  return until.toISOString();
}

/**
 * The API path for one page of a storefront's tours. One builder for the
 * server's first render and the client's filtered reads, so the two always
 * ask the same question.
 */
export function storefrontToursPath(
  slug: string,
  language: string,
  filters: StorefrontFilters,
  pageSize = STOREFRONT_PAGE_SIZE,
): string {
  const params = new URLSearchParams({
    language,
    limit: String(pageSize),
    offset: String((filters.page - 1) * pageSize),
  });
  if (filters.departureTo) params.set('departureTo', filters.departureTo);
  if (filters.origin) params.set('originCityId', String(filters.origin));
  if (filters.priceMin != null) params.set('priceMin', String(filters.priceMin));
  if (filters.priceMax != null) params.set('priceMax', String(filters.priceMax));
  return `/public/storefronts/${slug}/tours?${params.toString()}`;
}

/**
 * A storefront page's absolute address on its own host (`/` or `/en/...`),
 * for its canonical. Null when storefronts are not configured.
 */
export function storefrontUrl(
  slug: string,
  locale: string,
  path = '/',
): string | null {
  const origin = storefrontOrigin(slug);
  if (!origin) return null;
  const localized =
    locale === defaultLocale
      ? path
      : path === '/'
        ? `/${locale}`
        : `/${locale}${path}`;
  return `${origin}${localized}`;
}
