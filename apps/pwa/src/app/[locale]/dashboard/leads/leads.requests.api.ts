'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  RejectTravelerRequestPayload,
  TravelerRequestDetail,
  TravelerRequestListResponse,
  TravelerRequestStatus,
} from './leads.requests.types';
import { CreateLeadPayload, LeadDetail } from './leads.types';

const REQUESTS_KEY = '/lead-requests';

export function useTravelerRequests(
  status: TravelerRequestStatus,
  limit: number,
  enabled = true,
) {
  const swr = useSWR<TravelerRequestListResponse>(
    enabled ? `${REQUESTS_KEY}?status=${status}&limit=${limit}` : null,
    fetcher,
    { keepPreviousData: true },
  );
  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}

/** Only the pending count, for the tab badge; one small request. */
export function usePendingRequestCount(enabled = true) {
  const { data } = useSwrHelper(
    useSWR<TravelerRequestListResponse>(
      enabled ? `${REQUESTS_KEY}?status=pending&limit=1` : null,
      fetcher,
    ),
  );
  return data?.counts.pending;
}

export function useTravelerRequest(id: number | undefined) {
  return useSwrHelper(
    useSWR<TravelerRequestDetail>(id ? `${REQUESTS_KEY}/${id}` : null, fetcher),
  );
}

/** Answers with the lead the request became — the existing one on a repeat. */
export function useAcceptTravelerRequest(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${REQUESTS_KEY}/${id}/accept`,
      postFetcher<CreateLeadPayload, LeadDetail>,
    ),
  );
}

export function useRejectTravelerRequest(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${REQUESTS_KEY}/${id}/reject`,
      postFetcher<RejectTravelerRequestPayload, TravelerRequestDetail>,
    ),
  );
}

export function useRestoreTravelerRequest(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${REQUESTS_KEY}/${id}/restore`,
      postFetcher<Record<string, never>, TravelerRequestDetail>,
    ),
  );
}
