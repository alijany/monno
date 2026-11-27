'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import type { ApiError } from '@/libs/api/api.types.error';
import {
  deleteFetcher,
  fetcher,
  patchFetcher,
  postFetcher,
  putFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR, { useSWRConfig } from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  MyPartner,
  MyPartnerState,
  PartnerApplicationPayload,
  PartnerCatalogFilters,
  PartnerCatalogResponse,
  PartnerSelectionResponse,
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

// --- offers and selection (E10-3) ------------------------------------------

const CATALOG_KEY = '/partners/me/offers';
const SELECTIONS_KEY = '/partners/me/selections';

export function usePartnerCatalog(filters: PartnerCatalogFilters) {
  const params = new URLSearchParams();
  if (filters.destination) params.set('destination', filters.destination);
  if (filters.departureTo) params.set('departureTo', filters.departureTo);
  params.set('limit', String(filters.limit));
  params.set('offset', String(filters.offset));

  return useSwrHelper(
    useSWR<PartnerCatalogResponse>(`${CATALOG_KEY}?${params}`, fetcher, {
      // Changing a filter or page keeps the current cards until the next ones
      // arrive, instead of flashing a spinner.
      keepPreviousData: true,
    }),
  );
}

export function usePartnerSelections() {
  return useSwrHelper(
    useSWR<PartnerSelectionResponse>(SELECTIONS_KEY, fetcher),
  );
}

export type SelectionChange =
  | { action: 'select'; offerId: number }
  | { action: 'unselect'; offerId: number }
  | { action: 'reorder'; offerIds: number[] };

/** Every change answers with the whole selection, which becomes the cache. */
function changeSelection(
  url: string,
  { arg }: { arg: SelectionChange },
): Promise<PartnerSelectionResponse> {
  if (arg.action === 'reorder') {
    return putFetcher<{ offerIds: number[] }, PartnerSelectionResponse>(
      `${url}/order`,
      { arg: { offerIds: arg.offerIds } },
    );
  }
  const offerUrl = `${url}/${arg.offerId}`;
  return arg.action === 'select'
    ? putFetcher<Record<string, never>, PartnerSelectionResponse>(offerUrl, {
        arg: {},
      })
    : deleteFetcher<PartnerSelectionResponse>(offerUrl);
}

/**
 * Select, unselect and reorder. The answer replaces the cached selection, and
 * every catalog page is revalidated so its `selected` flags follow.
 */
export function useChangeSelection() {
  const { mutate } = useSWRConfig();
  const mutation = useSwrMutationHelper(
    useSWRMutation(SELECTIONS_KEY, changeSelection, {
      populateCache: true,
      revalidate: false,
      onSuccess: () => {
        mutate(
          (key) => typeof key === 'string' && key.startsWith(CATALOG_KEY),
        );
      },
    }),
  );
  return mutation;
}
