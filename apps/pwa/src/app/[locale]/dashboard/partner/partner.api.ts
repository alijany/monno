'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import type { ApiError } from '@/libs/api/api.types.error';
import {
  deleteFetcher,
  fetcher,
  formDataFetcher,
  patchFetcher,
  postFetcher,
  putFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR, { useSWRConfig } from 'swr';
import useSWRMutation from 'swr/mutation';
import type { StorefrontTheme } from '@/libs/storefront/storefront.theme';
import {
  MyPartner,
  MyPartnerState,
  MyStorefrontPage,
  PartnerApplicationPayload,
  PartnerCatalogFilters,
  PartnerCatalogResponse,
  PartnerOrderListResponse,
  PARTNER_ORDERS_PAGE_SIZE,
  PartnerSelectionResponse,
  SlugAvailability,
  StorefrontTemplateId,
} from './partner.types';
import type { StorefrontPageData } from '../../s/storefront.types';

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

export function useMyPartner(enabled = true) {
  return useSwrHelper(
    useSWR<MyPartnerState>(enabled ? MY_PARTNER_KEY : null, myPartnerFetcher),
  );
}

/**
 * One uncached read, for choosing where a sign-in lands: the SWR cache can
 * still hold the previous account's answer in the same tab.
 */
export function fetchMyPartner() {
  return myPartnerFetcher(MY_PARTNER_KEY);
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

// --- attributed orders (E10-9) ---------------------------------------------

/** `page` counts from 1, as the shared `Pagination` does. */
export function usePartnerOrders(page: number) {
  const params = new URLSearchParams({
    limit: String(PARTNER_ORDERS_PAGE_SIZE),
    offset: String((page - 1) * PARTNER_ORDERS_PAGE_SIZE),
  });
  return useSwrHelper(
    useSWR<PartnerOrderListResponse>(`/partners/me/orders?${params}`, fetcher, {
      keepPreviousData: true,
    }),
  );
}

// --- storefront page (E10-6) -----------------------------------------------

const STOREFRONT_PAGE_KEY = '/partners/me/storefront-page';

/**
 * Every write answers with the whole page state, which becomes the cache.
 * Template, theme and logo changes edit the draft while one exists.
 * `language` is the dashboard's locale: it picks the language of a template's
 * placeholder copy, which the backend never negotiates itself.
 */
export function useMyStorefrontPage(language: string) {
  return useSwrHelper(
    useSWR<MyStorefrontPage>(storefrontPageKey(language), fetcher),
  );
}

function storefrontPageKey(language: string) {
  return `${STOREFRONT_PAGE_KEY}?language=${language}`;
}

/**
 * The editor's autosave (brief 031). The answer becomes the cached page
 * state, so the settings page sees the draft without refetching.
 */
export function useSaveStorefrontDraft(language: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      storefrontPageKey(language),
      (_key: string, { arg }: { arg: StorefrontPageData }) =>
        putFetcher<
          { data: StorefrontPageData; language: string },
          MyStorefrontPage
        >(`${STOREFRONT_PAGE_KEY}/draft`, { arg: { data: arg, language } }),
      { populateCache: true, revalidate: false },
    ),
  );
}

/** Makes the saved draft the live storefront. */
export function publishStorefrontDraft(
  language: string,
): Promise<MyStorefrontPage> {
  return postFetcher<Record<string, never>, MyStorefrontPage>(
    `${STOREFRONT_PAGE_KEY}/publish?language=${language}`,
    { arg: {} },
  );
}

/** Drops the draft; the published page is what remains. */
export function discardStorefrontDraft(
  language: string,
): Promise<MyStorefrontPage> {
  return deleteFetcher<MyStorefrontPage>(
    `${STOREFRONT_PAGE_KEY}/draft?language=${language}`,
  );
}

export type StorefrontPageChange =
  | { action: 'template'; templateId: StorefrontTemplateId }
  | {
      action: 'theme';
      theme: StorefrontTheme;
      logoAssetKey?: string;
      brandColor?: string;
    }
  | { action: 'logo'; file: File }
  | { action: 'heroImage'; blockId: string; file: File }
  | { action: 'removeHeroImage'; blockId: string };

export function changeStorefrontPage(
  language: string,
  change: StorefrontPageChange,
): Promise<MyStorefrontPage> {
  if (change.action === 'template') {
    return putFetcher<
      { templateId: StorefrontTemplateId; language: string },
      MyStorefrontPage
    >(`${STOREFRONT_PAGE_KEY}/template`, {
      arg: { templateId: change.templateId, language },
    });
  }
  if (change.action === 'theme') {
    return patchFetcher<
      {
        theme: StorefrontTheme;
        logoAssetKey?: string;
        brandColor?: string;
        language: string;
      },
      MyStorefrontPage
    >(`${STOREFRONT_PAGE_KEY}/theme`, {
      arg: {
        theme: change.theme,
        logoAssetKey: change.logoAssetKey,
        brandColor: change.brandColor,
        language,
      },
    });
  }
  if (change.action === 'removeHeroImage') {
    return deleteFetcher<MyStorefrontPage>(
      `${STOREFRONT_PAGE_KEY}/hero-image?${new URLSearchParams({ blockId: change.blockId, language })}`,
    );
  }
  const form = new FormData();
  form.append('file', change.file);
  if (change.action === 'heroImage') {
    return formDataFetcher<MyStorefrontPage>(
      `${STOREFRONT_PAGE_KEY}/hero-image?${new URLSearchParams({ blockId: change.blockId, language })}`,
      { arg: form },
    );
  }
  return formDataFetcher<MyStorefrontPage>(
    `${STOREFRONT_PAGE_KEY}/logo?language=${language}`,
    { arg: form },
  );
}
