'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  fetcher,
  patchFetcher,
  postFetcher,
} from '@/libs/api/api.util.fetcher';
import type { ManagerAccount } from '@/components/manager/manager.types';
import type { PricingSettings } from '@/components/pricing-settings/pricing-settings.types';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AgenciesReviewResponse,
  AgencyAdminDetail,
  AgencyReviewItem,
  ChangeOwnerPayload,
  ChangeStatusPayload,
  CrawlSetupPayload,
  CreateAgencyPayload,
  CreatedAgency,
  QueueFilter,
  ReviewWebsitePayload,
  WebsiteCrawlSetup,
} from './agencies.types';

export function agenciesReviewKey(filter: QueueFilter) {
  if (filter === 'website-pending') return '/agencies?websiteReview=pending';
  return filter === 'all' ? '/agencies' : `/agencies?status=${filter}`;
}

export function useAgenciesForReview(filter: QueueFilter) {
  return useSwrHelper(
    useSWR<AgenciesReviewResponse>(agenciesReviewKey(filter), fetcher),
  );
}

/** One agency for the admin detail page; `undefined` keys the request off. */
export function useAgencyDetail(agencyId?: number) {
  return useSwrHelper(
    useSWR<AgencyAdminDetail>(
      agencyId ? `/agencies/${agencyId}` : null,
      fetcher,
    ),
  );
}

/**
 * Staff-side creation, with the manager who will own it. The new agency starts
 * pending; activation stays its own decision on the detail page.
 */
export function useCreateAgency() {
  return useSwrMutationHelper(
    useSWRMutation('/agencies', postFetcher<CreateAgencyPayload, CreatedAgency>),
  );
}

/**
 * Name who owns the agency. Changes the membership, never an account — the
 * handover for an agency staff onboarded under their own sign-in.
 */
export function useChangeAgencyOwner(agencyId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/agencies/${agencyId}/ownership`,
      postFetcher<ChangeOwnerPayload, { owner: ManagerAccount }>,
    ),
  );
}

/**
 * Activation and suspension go to their own route, not the generic agency
 * update, because the reason is mandatory there and optional here (E4-9).
 */
export function useChangeAgencyStatus(agencyId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/agencies/${agencyId}/status`,
      patchFetcher<ChangeStatusPayload, { agency: AgencyReviewItem }>,
    ),
  );
}

/** Keyed on the detail read, so saving re-reads the agency. */
export function useSetAgencyPricingSettings(agencyId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/agencies/${agencyId}`,
      patchFetcher<Partial<PricingSettings>, unknown>,
    ),
  );
}

/**
 * The website decision, keyed by *channel* rather than agency (E4-10) — it
 * judges an address, and an address can be replaced while the agency stays put.
 * Separate from the status mutation so neither can be recorded as a side effect
 * of the other.
 */
export function useReviewWebsite(channelId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/agencies/channels/${channelId}/review`,
      patchFetcher<ReviewWebsitePayload, { agency: AgencyReviewItem }>,
    ),
  );
}

/**
 * Where this website stands between "approved address" and "scheduled crawl".
 * Read only on the agency's detail page — `null` keys the request off, so the
 * list itself never fans out one of these per row.
 */
export function useWebsiteCrawlSetup(channelId?: number) {
  return useSwrHelper(
    useSWR<WebsiteCrawlSetup>(
      channelId ? `/extraction/agency-websites/${channelId}/setup` : null,
      fetcher,
      // A blocked or stale setup is a real answer the section renders, not a
      // transient failure worth hammering the API over.
      { shouldRetryOnError: false },
    ),
  );
}

/**
 * One action for the whole composition: target, channel link, active recipe,
 * and the enabled default schedule. Idempotent server-side, so a retry after a
 * partial setup finishes it rather than building a second one.
 */
export function useSetupWebsiteCrawl(channelId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `/extraction/agency-websites/${channelId}/setup`,
      postFetcher<CrawlSetupPayload, WebsiteCrawlSetup>,
    ),
  );
}
