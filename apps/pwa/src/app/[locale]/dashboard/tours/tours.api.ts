import { useSwrHelper, useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import {
  fetcher,
  patchFetcher,
  postFetcher,
  putFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AgenciesResponse,
  CreateTourDto,
  SetDeparturesAvailabilityDto,
  SetVariantAvailabilityDto,
  Tour,
  TourHotelReview,
  ToursResponse,
  UpdateTourDto,
} from './tours.types';

export interface TourFilters {
  agencyId?: number;
  soldOut?: boolean;
  /** Structured destination filter — set by the city picker. */
  destinationCityId?: number;
  /**
   * Only tours whose destination couldn't be resolved to a place (ambiguous or
   * unmatched) — the review queue, see
   * docs/engine/tour-destination-resolution.md §3.
   */
  needsDestinationReview?: boolean;
}

export function useTours(filters: TourFilters = {}) {
  const params = new URLSearchParams();
  if (filters.agencyId) params.set('agencyId', String(filters.agencyId));
  if (filters.soldOut != null) params.set('soldOut', String(filters.soldOut));
  if (filters.destinationCityId != null) {
    params.set('destinationCityId', String(filters.destinationCityId));
  }
  if (filters.needsDestinationReview) {
    params.set('needsDestinationReview', 'true');
  }
  const query = params.toString();
  const swr = useSWR<ToursResponse>(
    `/tours${query ? `?${query}` : ''}`,
    fetcher,
  );
  return useSwrHelper(swr);
}

export function useAgencies() {
  const swr = useSWR<AgenciesResponse>('/agencies', fetcher);
  return useSwrHelper(swr);
}

export function useTourHotelReviews(tourId?: number) {
  return useSwrHelper(useSWR<{ items: TourHotelReview[] }>(
    tourId ? `/tours/hotel-matches/groups?tourId=${tourId}&limit=100` : null,
    fetcher,
  ));
}

export function useCreateTour() {
  const swr = useSWRMutation('/tours', postFetcher<CreateTourDto, Tour>);
  return useSwrMutationHelper(swr);
}

/** Marks dates full, or puts them back on sale (E1-4). */
export function useSetDeparturesAvailability(tourId: number) {
  const swr = useSWRMutation(
    `/tours/${tourId}/availability`,
    putFetcher<SetDeparturesAvailabilityDto, { success: boolean }>,
  );
  return useSwrMutationHelper(swr);
}

/** Edit a tour's fields — full-replace on `variants` when included (M2.5). */
export function useUpdateTour(tourId: number) {
  const swr = useSWRMutation(
    `/tours/${tourId}`,
    patchFetcher<UpdateTourDto, Tour>,
  );
  return useSwrMutationHelper(swr);
}

/** One hotel option, on every date (M2.5). */
export function useSetVariantAvailability(tourId: number, variantId: number) {
  const swr = useSWRMutation(
    `/tours/${tourId}/variants/${variantId}/availability`,
    putFetcher<SetVariantAvailabilityDto, { success: boolean }>,
  );
  return useSwrMutationHelper(swr);
}
