import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import {
  PublicTour,
  PublicTourFilters,
  PublicToursResponse,
} from './tours.types';

/** Tours per page in the public listing. */
export const TOURS_PAGE_SIZE = 12;

function toQuery(filters: PublicTourFilters): string {
  const params = new URLSearchParams();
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
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** Public browse — no auth; the endpoint applies its own visibility rules. */
export function usePublicTours(filters: PublicTourFilters = {}) {
  const swr = useSWR<PublicToursResponse>(
    `/public/tours${toQuery(filters)}`,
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
