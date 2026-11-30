'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  StartedPaymentAttempt,
  TravelerTourOrder,
  TravelerTourOrderListResponse,
} from './orders.types';

const ORDERS_KEY = '/tour-orders/me';

export function useMyOrders(limit: number) {
  const swr = useSWR<TravelerTourOrderListResponse>(
    `${ORDERS_KEY}?limit=${limit}`,
    fetcher,
    { keepPreviousData: true },
  );
  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}

export function useMyOrder(reference: string) {
  return useSwrHelper(
    useSWR<TravelerTourOrder>(
      `${ORDERS_KEY}/${encodeURIComponent(reference)}`,
      fetcher,
    ),
  );
}

/** Unpaid only; a repeat answers with the canceled order. */
export function useCancelMyOrder(reference: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${ORDERS_KEY}/${encodeURIComponent(reference)}/cancel`,
      postFetcher<Record<string, never>, TravelerTourOrder>,
    ),
  );
}

/**
 * Start (or, with the same key, resume) a payment for the order's payable.
 * Only the method and an idempotency key are sent: the amount comes from the
 * payable on the server.
 */
export function useStartPayment(payablePublicId: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/payables/${payablePublicId}/payment-attempts` as string,
      postFetcher<{ method: string; idempotencyKey: string }, StartedPaymentAttempt>,
    ),
  );
}
