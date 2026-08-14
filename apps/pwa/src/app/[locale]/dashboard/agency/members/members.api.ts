'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  deleteFetcher,
  fetcher,
  postFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import { MY_AGENCY_KEY } from '../agency.api';
import {
  AgencyMember,
  AgencyMembersResponse,
  InviteMemberPayload,
} from './members.types';

export const MEMBERS_KEY = `${MY_AGENCY_KEY}/members`;

export function useAgencyMembers() {
  return useSwrHelper(useSWR<AgencyMembersResponse>(MEMBERS_KEY, fetcher));
}

export function useInviteMember() {
  return useSwrMutationHelper(
    useSWRMutation(
      MEMBERS_KEY,
      postFetcher<InviteMemberPayload, { member: AgencyMember }>,
    ),
  );
}

/**
 * Both take the membership id in the URL, so each is keyed on the list rather
 * than on its own endpoint — one revalidation refreshes the screen the action
 * was taken from.
 */
export function useRemoveMember(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(MEMBERS_KEY, () =>
      deleteFetcher<{ success: true }>(`${MEMBERS_KEY}/${id}`),
    ),
  );
}

/**
 * Hands the agency to another member. Also revalidates `/agencies/me`: the
 * caller's own permissions change with it, and the panel must stop offering
 * what they can no longer do.
 */
export function useTransferOwnership(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(MEMBERS_KEY, () =>
      postFetcher<Record<string, never>, { member: AgencyMember }>(
        `${MEMBERS_KEY}/${id}/ownership`,
        { arg: {} },
      ),
    ),
  );
}
