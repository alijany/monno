'use client';

import type { PricingSettings } from '@/components/pricing-settings/pricing-settings.types';
import { useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { deleteFetcher, putFetcher } from '@/libs/api/api.util.fetcher';
import useSWRMutation from 'swr/mutation';
import { MY_AGENCY_KEY } from '../agency.api';
import { MyAgencyResponse } from '../agency.types';
import { SetWebsiteDeclinedPayload, SetWebsitePayload } from './website.types';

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

/**
 * Records "we have no website", and takes it back (E4-11). Same key as the
 * others: the answer is read off the agency envelope, so the home screen's card
 * and this surface can never disagree about it.
 */
export function useSetWebsiteDeclined() {
  return useSwrMutationHelper(
    useSWRMutation(
      MY_AGENCY_KEY,
      (_key: string, options: { arg: SetWebsiteDeclinedPayload }) =>
        putFetcher<SetWebsiteDeclinedPayload, MyAgencyResponse>(
          `${WEBSITE_URL}/declined`,
          options,
        ),
    ),
  );
}

/** The default price basis; owner-only on the server. */
export function useSetPricingSettings() {
  return useSwrMutationHelper(
    useSWRMutation(
      MY_AGENCY_KEY,
      (_key: string, options: { arg: Pick<PricingSettings, 'defaultPriceBasis'> }) =>
        putFetcher<Pick<PricingSettings, 'defaultPriceBasis'>, MyAgencyResponse>(
          `${WEBSITE_URL}/settings`,
          options,
        ),
    ),
  );
}
