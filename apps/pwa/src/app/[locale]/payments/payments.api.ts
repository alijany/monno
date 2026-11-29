import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import { PaymentAttempt, UNSETTLED_STATUSES } from './payments.types';

/** How often an unsettled attempt is re-read while the payer waits. */
const POLL_MS = 3000;

/** The attempt, re-read until it reaches a terminal status. */
export function usePaymentAttempt(publicId: string) {
  return useSwrHelper(
    useSWR<PaymentAttempt>(`/payment-attempts/${publicId}`, fetcher, {
      refreshInterval: (latest) =>
        latest && !UNSETTLED_STATUSES.includes(latest.status) ? 0 : POLL_MS,
    }),
  );
}
