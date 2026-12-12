'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  deleteFetcher,
  fetcher,
  formDataFetcher,
  patchFetcher,
  postFetcher,
  putFetcher,
} from '@/libs/api/api.util.fetcher';
import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  MyTour,
  MyToursSort,
  MyToursResponse,
  MyToursView,
  MyTourPayload,
  PartnerOfferState,
  PutPartnerOfferPayload,
  SetDeparturesAvailabilityPayload,
  SetSeatsPayload,
  SetVariantAvailabilityPayload,
} from './my-tours.types';

const MY_TOURS_KEY = '/tours/me';

export interface MyTourFilters {
  q?: string;
  view?: MyToursView;
  sort?: MyToursSort;
  source?: string;
  /** Grows as the agency asks for more; the server pages from the top. */
  limit?: number;
}

export function useMyTours(filters: MyTourFilters = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.view) params.set('view', filters.view);
  if (filters.sort) params.set('sort', filters.sort);
  // The panel calls it a source, the tour store calls it a channel — the server
  // owns the vocabulary, so the translation happens here rather than leaking
  // `channel` into the agency-facing types.
  if (filters.source) params.set('channel', filters.source);
  if (filters.limit) params.set('limit', String(filters.limit));

  const query = params.toString();
  const swr = useSWR<MyToursResponse>(
    `${MY_TOURS_KEY}${query ? `?${query}` : ''}`,
    fetcher,
    // Filtering and "show more" both change the key, and without this the list
    // the agency is looking at is thrown away for a spinner every time —
    // scrolled to the bottom, pressing "show more" used to bounce them back to
    // the top. Keeping the previous page on screen turns both into an update
    // instead of a reload; `isValidating` below is what says it's in flight.
    { keepPreviousData: true },
  );

  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}

/** One own tour, in the same projection as the list — its management page. */
export function useMyTour(tourId: number | null) {
  return useSwrHelper(
    useSWR<{ tour: MyTour }>(
      tourId ? `${MY_TOURS_KEY}/${tourId}` : null,
      fetcher,
    ),
  );
}

export function useCreateMyTour() {
  return useSwrMutationHelper(
    useSWRMutation(MY_TOURS_KEY, postFetcher<MyTourPayload, { tour: MyTour }>),
  );
}

export function useUpdateMyTour(tourId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${MY_TOURS_KEY}/${tourId}`,
      patchFetcher<MyTourPayload, { tour: MyTour }>,
    ),
  );
}

/**
 * Marks dates full, or puts them back on sale — on crawled tours too (E4-4).
 * A plain call rather than a mutation hook: the list offers an undo that can
 * outlive the row it was pressed on.
 */
export function setDeparturesAvailability(
  tourId: number,
  payload: SetDeparturesAvailabilityPayload,
): Promise<{ tour: MyTour }> {
  return putFetcher<SetDeparturesAvailabilityPayload, { tour: MyTour }>(
    `${MY_TOURS_KEY}/${tourId}/availability`,
    { arg: payload },
  );
}

/**
 * Re-reads whatever is on screen about the agency's tours — the list, a tour,
 * its partner offer — and resolves once it is fresh. Capacity shows in all of
 * them, so a change to it refreshes all of them.
 */
export function useRefreshMyTours() {
  const { mutate } = useSWRConfig();
  return useCallback(
    () =>
      mutate(
        (key) => typeof key === 'string' && key.startsWith(MY_TOURS_KEY),
      ),
    [mutate],
  );
}

/** A seat count for Monno bookings; null clears it (E10-7). */
export function useSetMyTourSeats(tourId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${MY_TOURS_KEY}/${tourId}/seats`,
      putFetcher<SetSeatsPayload, { tour: MyTour }>,
    ),
  );
}

/** One hotel option on every date — also allowed on crawled tours (E4-4). */
export function useSetMyVariantAvailability(tourId: number, variantId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${MY_TOURS_KEY}/${tourId}/variants/${variantId}/availability`,
      putFetcher<SetVariantAvailabilityPayload, { tour: MyTour }>,
    ),
  );
}

/**
 * Photos are one-shot calls rather than SWR mutation hooks, for the same reason
 * `findCityByName` is: they run from event handlers, sometimes in a loop — a
 * newly created tour uploads each picked file in turn, and a hook can't be
 * called with an id that didn't exist when the component rendered. Both still
 * go through the shared fetchers, so auth and error shape are unchanged.
 */
export function uploadTourImage(
  tourId: number,
  file: File,
): Promise<{ tour: MyTour }> {
  const form = new FormData();
  form.append('file', file);

  return formDataFetcher<{ tour: MyTour }>(`${MY_TOURS_KEY}/${tourId}/images`, {
    arg: form,
  });
}

export function deleteTourImage(
  tourId: number,
  url: string,
): Promise<{ tour: MyTour }> {
  return deleteFetcher<{ tour: MyTour }>(
    `${MY_TOURS_KEY}/${tourId}/images?url=${encodeURIComponent(url)}`,
  );
}

/**
 * A tour's partner offer (E10-2). `basisPoints` asks the server for the
 * earnings preview at a rate being typed, so the preview is never computed
 * twice in two places; `null` tourId keys the request off.
 */
export function usePartnerOffer(tourId: number | null, basisPoints?: number) {
  const query = basisPoints ? `?basisPoints=${basisPoints}` : '';
  return useSwrHelper(
    useSWR<PartnerOfferState>(
      tourId ? `${MY_TOURS_KEY}/${tourId}/partner-offer${query}` : null,
      fetcher,
      { keepPreviousData: true, revalidateOnFocus: false },
    ),
  );
}

export function usePutPartnerOffer(tourId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${MY_TOURS_KEY}/${tourId}/partner-offer`,
      putFetcher<PutPartnerOfferPayload, PartnerOfferState>,
    ),
  );
}

export function useClosePartnerOffer(tourId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${MY_TOURS_KEY}/${tourId}/partner-offer/close`,
      postFetcher<Record<string, never>, PartnerOfferState>,
    ),
  );
}

/**
 * The tour's own instant-checkout choice; null follows the agency default.
 * Keyed on the offer read so the panel shows the server's new readiness.
 */
export function useSetOfferInstantCheckout(tourId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${MY_TOURS_KEY}/${tourId}/partner-offer`,
      (key: string, options: { arg: { instantCheckout: boolean | null } }) =>
        putFetcher<{ instantCheckout: boolean | null }, PartnerOfferState>(
          `${key}/instant-checkout`,
          options,
        ),
    ),
  );
}
