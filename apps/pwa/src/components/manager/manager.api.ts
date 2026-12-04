'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, patchFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import { ManagerCandidatesResponse, UpdateManagerPayload } from './manager.types';

/**
 * Accounts matching a name, phone or email, for the manager picker. An empty
 * query keys the request off — the picker lists nothing until staff type.
 */
export function useManagerCandidates(search: string) {
  const query = search.trim();
  return useSwrHelper(
    useSWR<ManagerCandidatesResponse>(
      query
        ? `/users?${new URLSearchParams({ search: query, limit: '6' })}`
        : null,
      fetcher,
      { keepPreviousData: true },
    ),
  );
}

/**
 * Correct a manager's account through the owning domain's route
 * (`/agencies/:id/owner`, `/partners/:id/owner`): the domain resolves *whose*
 * account from its own row, so the client never names a user id here.
 */
export function useUpdateManager(endpoint: string) {
  return useSwrMutationHelper(
    useSWRMutation(endpoint, patchFetcher<UpdateManagerPayload, unknown>),
  );
}
