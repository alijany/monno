'use client';

import { useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { postFetcher } from '@/libs/api/api.util.fetcher';
import useSWRMutation from 'swr/mutation';
import {
  CreateSupportInquiryPayload,
  CreateSupportInquiryResponse,
} from './support.types';

/**
 * The panel's half of the inquiry pipeline. Identity is not sent: the API
 * derives the agency and the member from the session, and the shared fetcher
 * already carries `X-Agency-Id`.
 */
export function useCreateSupportInquiry() {
  return useSwrMutationHelper(
    useSWRMutation(
      '/agency-inquiries/support',
      postFetcher<CreateSupportInquiryPayload, CreateSupportInquiryResponse>,
    ),
  );
}
