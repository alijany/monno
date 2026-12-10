'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AgencyBookingDetail,
  AgencyBookingListResponse,
  BookingListFilter,
  ConfirmBookingPayload,
  DeclineBookingPayload,
} from './bookings.types';

const BOOKINGS_KEY = '/tour-orders/agency';

function listKey({ view, tourId, departureId }: BookingListFilter, limit: number) {
  const params = new URLSearchParams({ view, limit: String(limit) });
  if (tourId) params.set('tourId', String(tourId));
  if (departureId) params.set('departureId', String(departureId));
  return `${BOOKINGS_KEY}?${params}`;
}

/**
 * One view of the agency's bookings, optionally for one tour or date. Also
 * the read behind the dashboard card, the tour page panel and the nav badge,
 * each with its own small `limit`.
 */
export function useAgencyBookings(
  filter: BookingListFilter,
  limit: number,
  enabled = true,
  options?: { refreshInterval?: number },
) {
  const swr = useSWR<AgencyBookingListResponse>(
    enabled ? listKey(filter, limit) : null,
    fetcher,
    { keepPreviousData: true, ...options },
  );
  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}

/**
 * Refetch every bookings read on screen — list, card, panel and badge use
 * different keys, and a decision on one booking moves it between views.
 */
export function useRefreshBookings() {
  const { mutate } = useSWRConfig();
  return useCallback(
    () =>
      mutate(
        (key) => typeof key === 'string' && key.startsWith(`${BOOKINGS_KEY}?`),
      ),
    [mutate],
  );
}

export function useAgencyBooking(reference: string) {
  return useSwrHelper(
    useSWR<AgencyBookingDetail>(
      `${BOOKINGS_KEY}/${encodeURIComponent(reference)}`,
      fetcher,
    ),
  );
}

export function useConfirmBooking(reference: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${BOOKINGS_KEY}/${encodeURIComponent(reference)}/confirm`,
      postFetcher<ConfirmBookingPayload, AgencyBookingDetail>,
    ),
  );
}

/** A paid immediate booking: confirm at the paid price. */
export function useFinalizeBooking(reference: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${BOOKINGS_KEY}/${encodeURIComponent(reference)}/finalize`,
      postFetcher<Record<string, never>, AgencyBookingDetail>,
    ),
  );
}

/** A paid immediate booking: decline; Monno refunds the traveler in full. */
export function useFinalDeclineBooking(reference: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${BOOKINGS_KEY}/${encodeURIComponent(reference)}/final-decline`,
      postFetcher<DeclineBookingPayload, AgencyBookingDetail>,
    ),
  );
}

export function useDeclineBooking(reference: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${BOOKINGS_KEY}/${encodeURIComponent(reference)}/decline`,
      postFetcher<DeclineBookingPayload, AgencyBookingDetail>,
    ),
  );
}
