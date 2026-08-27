import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import { useLocale } from 'next-intl';
import useSWR from 'swr';
import {
  PublicTour,
  PublicTourFilters,
  PublicToursResponse,
} from './tours.types';

/** Tours per page in the public listing. */
export const TOURS_PAGE_SIZE = 12;

function toQuery(filters: PublicTourFilters, language: string): string {
  const params = new URLSearchParams();
  params.set('language', language);
  if (filters.destination) params.set('destination', filters.destination);
  if (filters.destinationCityId != null) {
    params.set('destinationCityId', String(filters.destinationCityId));
  }
  if (filters.destinationCountryId != null) {
    params.set('destinationCountryId', String(filters.destinationCountryId));
  }
  if (filters.departureFrom) params.set('departureFrom', filters.departureFrom);
  if (filters.departureTo) params.set('departureTo', filters.departureTo);
  if (filters.limit != null) params.set('limit', String(filters.limit));
  if (filters.offset) params.set('offset', String(filters.offset));
  return `?${params.toString()}`;
}

/**
 * Public browse — no auth; the endpoint applies its own visibility rules.
 *
 * The active locale is sent as a filter rather than exposed as a browse
 * option: crawled tour text is never translated, so a listing is one language
 * at a time (docs/engine/localization.md §"Crawled content"). It is read here
 * instead of taken from `filters` so no caller can forget it.
 */
export function usePublicTours(filters: PublicTourFilters = {}) {
  const locale = useLocale();
  const swr = useSWR<PublicToursResponse>(
    `/public/tours${toQuery(filters, locale)}`,
    fetcher,
  );
  return useSwrHelper(swr);
}

/** Detail view. 404s for departed, removed, or non-listed tours. */
export function usePublicTour(id: string | number | undefined) {
  const swr = useSWR<PublicTour>(
    id ? `/public/tours/${id}` : null,
    fetcher,
  );
  return useSwrHelper(swr);
}
