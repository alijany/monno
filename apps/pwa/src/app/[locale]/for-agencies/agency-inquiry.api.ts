'use client';

import { useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { postFetcher } from '@/libs/api/api.util.fetcher';
import useSWRMutation from 'swr/mutation';
import {
  CreateAgencyInquiryPayload,
  CreateAgencyInquiryResponse,
} from './agency-inquiry.types';

export function useCreateAgencyInquiry() {
  return useSwrMutationHelper(
    useSWRMutation(
      '/agency-inquiries',
      postFetcher<CreateAgencyInquiryPayload, CreateAgencyInquiryResponse>,
    ),
  );
}
