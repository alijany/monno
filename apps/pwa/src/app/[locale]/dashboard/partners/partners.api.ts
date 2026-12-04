'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  fetcher,
  patchFetcher,
  postFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  ChangePartnerStatusPayload,
  CreatePartnerPayload,
  PARTNER_QUEUE_PAGE_SIZE,
  PartnerAdminDetail,
  PartnerQueueFilter,
  PartnerReviewItem,
  PartnersReviewResponse,
} from './partners.types';

export function partnersKey(
  filter: PartnerQueueFilter,
  page: number,
  search: string,
) {
  const params = new URLSearchParams({
    limit: String(PARTNER_QUEUE_PAGE_SIZE),
    offset: String((page - 1) * PARTNER_QUEUE_PAGE_SIZE),
  });
  if (filter !== 'all') params.set('status', filter);
  if (search) params.set('search', search);
  return `/partners?${params.toString()}`;
}

export function usePartners(
  filter: PartnerQueueFilter,
  page: number,
  search: string,
) {
  return useSwrHelper(
    useSWR<PartnersReviewResponse>(partnersKey(filter, page, search), fetcher),
  );
}

/** One partner for the admin detail page; `undefined` keys the request off. */
export function usePartnerDetail(partnerId?: number) {
  return useSwrHelper(
    useSWR<PartnerAdminDetail>(
      partnerId ? `/partners/${partnerId}` : null,
      fetcher,
    ),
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

/**
 * Staff-side creation, with the manager who will own the partner account.
 * Starts pending; the approval is recorded on the detail page.
 */
export function useCreatePartner() {
  return useSwrMutationHelper(
    useSWRMutation(
      '/partners',
      postFetcher<CreatePartnerPayload, { partner: PartnerReviewItem }>,
    ),
  );
}
