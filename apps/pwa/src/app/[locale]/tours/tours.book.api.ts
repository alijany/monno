'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  CreatedTourOrder,
  CreateTourOrderPayload,
  TourOrderPreview,
} from './tours.types';

/** Null key until the form has what the server needs to answer. */
export function useTourOrderPreview(
  tourId: number,
  departureId: number | undefined,
  variantId: number | undefined,
  travelerCount: number,
  enabled: boolean,
) {
  const query = new URLSearchParams({
    tourId: String(tourId),
    travelerCount: String(travelerCount),
  });
  if (departureId) query.set('departureId', String(departureId));
  if (variantId) query.set('variantId', String(variantId));
  const swr = useSWR<TourOrderPreview>(
    enabled ? `/tour-orders/preview?${query}` : null,
    fetcher,
    { keepPreviousData: true },
  );
  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}

export function useCreateTourOrder() {
  return useSwrMutationHelper(
    useSWRMutation(
      '/tour-orders',
      postFetcher<CreateTourOrderPayload, CreatedTourOrder>,
    ),
  );
}
