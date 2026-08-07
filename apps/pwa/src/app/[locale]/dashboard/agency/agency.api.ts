'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher, putFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  CreateAgencyPayload,
  MyAgencyResponse,
  UpsertAgencyPayload,
} from './agency.types';

export const MY_AGENCY_KEY = '/agencies/me';

export function useMyAgency() {
  return useSwrHelper(useSWR<MyAgencyResponse>(MY_AGENCY_KEY, fetcher));
}

export function useCreateMyAgency() {
  return useSwrMutationHelper(
    useSWRMutation(
      MY_AGENCY_KEY,
      postFetcher<CreateAgencyPayload, MyAgencyResponse>,
    ),
  );
}

export function useUpdateMyAgency() {
  return useSwrMutationHelper(
    useSWRMutation(
      MY_AGENCY_KEY,
      putFetcher<UpsertAgencyPayload, MyAgencyResponse>,
    ),
  );
}
