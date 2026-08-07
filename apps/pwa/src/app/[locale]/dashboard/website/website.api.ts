'use client';

import { useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { deleteFetcher, putFetcher } from '@/libs/api/api.util.fetcher';
import useSWRMutation from 'swr/mutation';
import { MY_AGENCY_KEY } from '../agency/agency.api';
import { MyAgencyResponse } from '../agency/agency.types';
import { SetWebsitePayload } from './website.types';

const WEBSITE_URL = `${MY_AGENCY_KEY}/website`;

/**
 * Both mutations are keyed on `/agencies/me` rather than on their own endpoint:
 * the website is read as part of the agency envelope, so keying it here is what
 * makes every screen showing it refresh on success.
 */
export function useSetWebsite() {
  return useSwrMutationHelper(
    useSWRMutation(
      MY_AGENCY_KEY,
      (_key: string, options: { arg: SetWebsitePayload }) =>
        putFetcher<SetWebsitePayload, MyAgencyResponse>(WEBSITE_URL, options),
    ),
  );
}

export function useRemoveWebsite() {
  return useSwrMutationHelper(
    useSWRMutation(MY_AGENCY_KEY, () =>
      deleteFetcher<MyAgencyResponse>(WEBSITE_URL),
    ),
  );
}
