'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, putFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  FeatureInterestResponse,
  FeatureKey,
  UpsertFeatureInterestPayload,
} from './features.types';

export const FEATURE_INTERESTS_KEY = '/feature-interests';

export function useFeatureInterests(enabled = true) {
  return useSwrHelper(
    useSWR<FeatureInterestResponse>(
      enabled ? FEATURE_INTERESTS_KEY : null,
      fetcher,
    ),
  );
}

/** Request, update, withdraw or renew — one idempotent answer per feature. */
export function useUpsertFeatureInterest(feature: FeatureKey) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${FEATURE_INTERESTS_KEY}/${feature}`,
      putFetcher<UpsertFeatureInterestPayload, FeatureInterestResponse>,
    ),
  );
}
