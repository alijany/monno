'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, patchFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AgenciesReviewResponse,
  AgencyReviewItem,
  ChangeStatusPayload,
  StatusFilter,
} from './agencies.types';

export function agenciesReviewKey(status: StatusFilter) {
  return status === 'all' ? '/agencies' : `/agencies?status=${status}`;
}

export function useAgenciesForReview(status: StatusFilter) {
  return useSwrHelper(
    useSWR<AgenciesReviewResponse>(agenciesReviewKey(status), fetcher),
  );
}

/**
 * Activation and suspension go to their own route, not the generic agency
 * update, because the reason is mandatory there and optional here (E4-9).
 */
export function useChangeAgencyStatus(agencyId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/agencies/${agencyId}/status`,
      patchFetcher<ChangeStatusPayload, { agency: AgencyReviewItem }>,
    ),
  );
}
