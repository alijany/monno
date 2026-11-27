'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import type { ApiError } from '@/libs/api/api.types.error';
import {
  fetcher,
  patchFetcher,
  postFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  MyPartner,
  MyPartnerState,
  PartnerApplicationPayload,
  SlugAvailability,
} from './partner.types';

const MY_PARTNER_KEY = '/partners/me';

async function myPartnerFetcher(url: string): Promise<MyPartnerState> {
  try {
    return { partner: await fetcher<MyPartner>(url) };
  } catch (error) {
    if ((error as ApiError).code === 'partner.not_found') {
      return { partner: null };
    }
    throw error;
  }
}

export function useMyPartner() {
  return useSwrHelper(useSWR<MyPartnerState>(MY_PARTNER_KEY, myPartnerFetcher));
}

export function useApplyPartner() {
  return useSwrMutationHelper(
    useSWRMutation(
      MY_PARTNER_KEY,
      postFetcher<PartnerApplicationPayload, MyPartner>,
    ),
  );
}

export function useUpdatePartner() {
  return useSwrMutationHelper(
    useSWRMutation(
      MY_PARTNER_KEY,
      patchFetcher<Partial<PartnerApplicationPayload>, MyPartner>,
    ),
  );
}

/** `null` keys the request off while the field is empty or badly formed. */
export function useSlugAvailability(slug: string | null) {
  return useSwrHelper(
    useSWR<SlugAvailability>(
      slug
        ? `/partners/slug-availability?slug=${encodeURIComponent(slug)}`
        : null,
      fetcher,
      { shouldRetryOnError: false, revalidateOnFocus: false },
    ),
  );
}
