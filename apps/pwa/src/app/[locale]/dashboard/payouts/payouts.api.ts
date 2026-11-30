'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  PAYOUT_PAGE_SIZE,
  PayoutFilter,
  PayoutQueueItem,
  PayoutQueueResponse,
} from './payouts.types';

export function usePayoutQueue(filter: PayoutFilter, page: number) {
  const params = new URLSearchParams({
    status: filter,
    limit: String(PAYOUT_PAGE_SIZE),
    offset: String((page - 1) * PAYOUT_PAGE_SIZE),
  });
  return useSwrHelper(
    useSWR<PayoutQueueResponse>(`/tour-orders/admin/payouts?${params}`, fetcher),
  );
}

export function useRecordPayout(reference: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/tour-orders/admin/${encodeURIComponent(reference)}/payout`,
      postFetcher<{ amountMinor: string; transferReference: string }, PayoutQueueItem>,
    ),
  );
}
