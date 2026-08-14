'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, patchFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AgencyInquiry,
  AgencyInquiryFilter,
  AgencyInquiryResponse,
  UpdateAgencyInquiryPayload,
} from './inquiries.types';

export function inquiryListKey(filter: AgencyInquiryFilter) {
  return filter === 'all'
    ? '/agency-inquiries'
    : `/agency-inquiries?status=${filter}`;
}

export function useAgencyInquiries(filter: AgencyInquiryFilter) {
  return useSwrHelper(
    useSWR<AgencyInquiryResponse>(inquiryListKey(filter), fetcher),
  );
}

export function useUpdateAgencyInquiry(inquiryId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/agency-inquiries/${inquiryId}`,
      patchFetcher<UpdateAgencyInquiryPayload, { inquiry: AgencyInquiry }>,
    ),
  );
}
