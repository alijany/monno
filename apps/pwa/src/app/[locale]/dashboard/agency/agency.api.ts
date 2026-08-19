'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher, putFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AgencyMembershipsResponse,
  CreateAgencyPayload,
  MyAgencyResponse,
  UpsertAgencyPayload,
} from './agency.types';

export const MY_AGENCY_KEY = '/agencies/me';
export const MY_MEMBERSHIPS_KEY = '/agencies/memberships';

export function useMyAgency() {
  return useSwrHelper(useSWR<MyAgencyResponse>(MY_AGENCY_KEY, fetcher));
}

/**
 * The agencies this account belongs to, by name. Unlike every other hook here
 * this one is not agency-scoped — it answers *which* agency, so the shell can
 * offer the choice.
 */
export function useMyAgencyMemberships(enabled = true) {
  return useSwrHelper(
    useSWR<AgencyMembershipsResponse>(
      // Skipped entirely for an account with no membership — there is nothing
      // to name, and the shell must not spend a request finding that out.
      enabled ? MY_MEMBERSHIPS_KEY : null,
      fetcher,
    ),
  );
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
