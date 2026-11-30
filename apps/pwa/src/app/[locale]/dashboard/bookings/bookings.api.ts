'use client';

import type { TourOrderStatus } from '@/components/booking/booking.constants';
import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AgencyBookingDetail,
  AgencyBookingListResponse,
  ConfirmBookingPayload,
  DeclineBookingPayload,
} from './bookings.types';

const BOOKINGS_KEY = '/tour-orders/agency';

export function useAgencyBookings(
  status: TourOrderStatus,
  limit: number,
  enabled = true,
) {
  const swr = useSWR<AgencyBookingListResponse>(
    enabled ? `${BOOKINGS_KEY}?status=${status}&limit=${limit}` : null,
    fetcher,
    { keepPreviousData: true },
  );
  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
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

/** A paid immediate booking: decline; Veravoy refunds the traveler in full. */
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
