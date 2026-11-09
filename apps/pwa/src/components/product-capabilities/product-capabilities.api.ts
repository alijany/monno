'use client';

import useSWR from 'swr';
import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';

export function useProductCapabilities() {
  const query = useSwrHelper(useSWR<{ instagram: boolean }>('/product-capabilities', fetcher));
  return { ...query, instagramAvailable: query.data?.instagram === true && !query.error && !query.isLoading };
}
