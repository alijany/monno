'use client';

import { useProductCapabilities } from '@/components/product-capabilities/product-capabilities.api';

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
import { InstagramConnection } from './instagram.types';

export const INSTAGRAM_CONNECTION_KEY = '/instagram/account';

export function useInstagramConnection() {
  const { instagramAvailable } = useProductCapabilities();
  return useSwrHelper(
    useSWR<InstagramConnection>(instagramAvailable ? INSTAGRAM_CONNECTION_KEY : null, fetcher),
  );
}

/**
 * Starts the OAuth flow: the panel asks for an authorize URL (authenticated, so
 * the grant is bound to this agency) and then navigates the browser to Meta.
 * A plain link could not do this — it would carry no token.
 */
export function useInstagramAuthorizeUrl() {
  return useSwrMutationHelper(
    useSWRMutation(
      '/instagram/oauth/authorize-url',
      postFetcher<Record<string, never>, { url: string }>,
    ),
  );
}

export function useDisconnectInstagram() {
  return useSwrMutationHelper(
    useSWRMutation(INSTAGRAM_CONNECTION_KEY, (url: string) =>
      deleteFetcher<{ disconnected: boolean }>(url),
    ),
  );
}

export function useRepairInstagram() {
  return useSwrMutationHelper(
    useSWRMutation(
      `${INSTAGRAM_CONNECTION_KEY}/repair`,
      postFetcher<Record<string, never>, InstagramConnection>,
    ),
  );
}
