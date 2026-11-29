import { storefrontOrigin } from '@/config/storefront.config';
import { defaultLocale } from '@/i18n/i18n.config';
import {
  STOREFRONT_PAGE_SIZE,
  StorefrontDepartureWindow,
  StorefrontFilters,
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

/** Persian and Arabic-Indic digits typed into a price field, as ASCII. */
export function asciiDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** A typed price as a whole number of toman, or undefined when it is not one. */
export function parsePrice(value: string): number | undefined {
  const digits = asciiDigits(value).replace(/[\s,٬،.]/g, '');
  if (!/^\d{1,13}$/.test(digits)) return undefined;
  return Number(digits);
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
