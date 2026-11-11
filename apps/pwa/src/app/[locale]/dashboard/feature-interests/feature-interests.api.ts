'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, patchFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AdminFeatureInterest,
  AdminFeatureInterestList,
  FeatureInterestFilters,
  FeatureInterestSummary,
  UpdateFeatureFollowUpPayload,
} from './feature-interests.types';

const BASE = '/admin/feature-interests';

export function featureInterestListKey(
  filters: FeatureInterestFilters,
  limit: number,
  offset: number,
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    const trimmed = value.trim();
    if (trimmed) params.set(key, trimmed);
  }
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  return `${BASE}?${params.toString()}`;
}

export function useAdminFeatureInterests(
  filters: FeatureInterestFilters,
  limit: number,
  offset: number,
) {
  return useSwrHelper(
    useSWR<AdminFeatureInterestList>(
      featureInterestListKey(filters, limit, offset),
      fetcher,
      { keepPreviousData: true },
    ),
  );
}

export function useFeatureInterestSummary() {
  return useSwrHelper(
    useSWR<FeatureInterestSummary>(`${BASE}/summary`, fetcher),
  );
}

export function useUpdateFeatureFollowUp(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${BASE}/${id}`,
      patchFetcher<UpdateFeatureFollowUpPayload, AdminFeatureInterest>,
    ),
  );
}
