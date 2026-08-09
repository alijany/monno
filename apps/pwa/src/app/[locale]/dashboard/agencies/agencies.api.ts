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
  QueueFilter,
  ReviewWebsitePayload,
} from './agencies.types';

export function agenciesReviewKey(filter: QueueFilter) {
  if (filter === 'website-pending') return '/agencies?websiteReview=pending';
  return filter === 'all' ? '/agencies' : `/agencies?status=${filter}`;
}

export function useAgenciesForReview(filter: QueueFilter) {
  return useSwrHelper(
    useSWR<AgenciesReviewResponse>(agenciesReviewKey(filter), fetcher),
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

/**
 * The website decision, keyed by *channel* rather than agency (E4-10) — it
 * judges an address, and an address can be replaced while the agency stays put.
 * Separate from the status mutation so neither can be recorded as a side effect
 * of the other.
 */
export function useReviewWebsite(channelId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/agencies/channels/${channelId}/review`,
      patchFetcher<ReviewWebsitePayload, { agency: AgencyReviewItem }>,
    ),
  );
}
