'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, patchFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  ChangePartnerStatusPayload,
  PARTNER_QUEUE_PAGE_SIZE,
  PartnerQueueFilter,
  PartnerReviewItem,
  PartnersReviewResponse,
} from './partners.types';

export function partnersReviewKey(filter: PartnerQueueFilter, page: number) {
  const params = new URLSearchParams({
    limit: String(PARTNER_QUEUE_PAGE_SIZE),
    offset: String((page - 1) * PARTNER_QUEUE_PAGE_SIZE),
  });
  if (filter !== 'all') params.set('status', filter);
  return `/partners?${params.toString()}`;
}

export function usePartnersForReview(filter: PartnerQueueFilter, page: number) {
  return useSwrHelper(
    useSWR<PartnersReviewResponse>(partnersReviewKey(filter, page), fetcher),
  );
}

export function useChangePartnerStatus(partnerId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/partners/${partnerId}/status`,
      patchFetcher<ChangePartnerStatusPayload, { partner: PartnerReviewItem }>,
    ),
  );
}
