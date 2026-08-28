'use client';

import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import { MyAgencyOverview } from './dashboard.types';

export const MY_AGENCY_OVERVIEW_KEY = '/agencies/me/overview';

/**
 * The dashboard's one read: tour counts and website-sync state together, so the
 * front door neither issues four filtered `/tours/me` requests nor infers
 * crawler state in the browser (E4-4).
 *
 * Its own hook rather than more of `/agencies/me`, and its own SWR key, so a
 * failure here can be retried on its own — the header, the checklist and the
 * Instagram card stay usable while it is refetching.
 */
export function useMyAgencyOverview(enabled = true) {
  return useSwrHelper(
    useSWR<MyAgencyOverview>(
      // Skipped before an agency exists: the response would be the empty setup
      // shape, and nothing on that screen renders it.
      enabled ? MY_AGENCY_OVERVIEW_KEY : null,
      fetcher,
    ),
  );
}
