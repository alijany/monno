'use client';

import { useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { postFetcher } from '@/libs/api/api.util.fetcher';
import useSWRMutation from 'swr/mutation';
import { TourRequestPayload, TourRequestReceipt } from './tours.types';

export function useSubmitTourRequest(tourId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/public/tours/${tourId}/requests`,
      postFetcher<TourRequestPayload, TourRequestReceipt>,
    ),
  );
}
