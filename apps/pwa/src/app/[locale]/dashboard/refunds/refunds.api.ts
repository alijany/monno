'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  REFUND_QUEUE_PAGE_SIZE,
  RefundQueueFilter,
  RefundQueueItem,
  RefundQueueResponse,
} from './refunds.types';

export function useRefundQueue(filter: RefundQueueFilter, page: number) {
  const params = new URLSearchParams({
    status: filter,
    limit: String(REFUND_QUEUE_PAGE_SIZE),
    offset: String((page - 1) * REFUND_QUEUE_PAGE_SIZE),
  });
  return useSwrHelper(
    useSWR<RefundQueueResponse>(
      `/tour-orders/admin/refunds?${params.toString()}`,
      fetcher,
    ),
  );
}

/** Record the manual transfer; the amount is the booking's, never typed. */
export function useRecordRefund(reference: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/tour-orders/admin/${encodeURIComponent(reference)}/refund`,
      postFetcher<{ transferReference: string }, RefundQueueItem>,
    ),
  );
}
