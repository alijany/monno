import type { ManagerAccount, ManagerPayload } from '@/components/manager/manager.types';
import type { PricingSettings } from '@/components/pricing-settings/pricing-settings.types';
import { AgencyStatus } from '../agency/agency.types';
import { AgencyMember } from '../agency/members/members.types';
import { AgencyTourCounts, WebsiteSync } from '../dashboard.types';

export type Tier0Check =
  | 'publicHtml'
  | 'stableUrls'
  | 'discoverableListing'
  | 'priceInText'
  | 'politeCrawling';

export type Tier0Result = Record<Tier0Check, boolean>;

export interface WebsiteReview {
  tier0: Tier0Result;
  checkedAt: string;
}

/**
 * The Tier-0 bar, in the operator's words
 * (docs/discovery/agency-site-standards.md §Tier 0). Deliberately "almost
 * embarrassing" — all three pilot sites pass it. Each hint says what the check
 * is *not*, because that is where an operator would otherwise guess.
 */
export const TIER0_ITEMS: {
  key: Tier0Check;
}[] = [
  { key: 'publicHtml' },
  { key: 'stableUrls' },
  { key: 'discoverableListing' },
  { key: 'priceInText' },
  { key: 'politeCrawling' },
];

/** Where the operator's acceptance decision on an address stands (E4-10). */
export type WebsiteReviewStatus = 'pending' | 'approved' | 'rejected';

/** The language a channel publishes its tours in — mirrors `AppLocale`. */
export type ChannelContentLanguage = 'fa' | 'en';

export interface AgencyReviewWebsite {
  /** Channel id — what a decision is recorded against. */
  id: number;
  url: string;
  crawlConsent: boolean;
  consentAt?: string;
  /** What the site publishes in; drives free-text display on the public site. */
  contentLanguage: ChannelContentLanguage;
  linked: boolean;
  review?: WebsiteReview;
  reviewStatus: WebsiteReviewStatus;
  reviewedAt?: string;
  /** Absent on rows back-filled by migration — nobody recorded who decided. */
  reviewedBy?: string;
  reviewNote?: string;
}

export interface AgencyReviewInstagram {
  username: string;
  status: 'connected' | 'expired' | 'revoked';
  connectedAt?: string;
}

export interface AgencyReviewItem extends PricingSettings {
  id: number;
  name: string;
  status: AgencyStatus;
  phone?: string;
  licenseNumber?: string;
  notes?: string;
  /** False for the agencies E1 created admin-side, before self-signup existed. */
  hasOwner: boolean;
  /** Name-or-phone of the owning account, when there is one. */
  owner?: string;
  createdAt: string;
  statusReason?: string;
  statusChangedAt?: string;
  statusChangedBy?: string;
  website?: AgencyReviewWebsite;
  instagram?: AgencyReviewInstagram;
}

export interface AgenciesReviewResponse {
  items: AgencyReviewItem[];
  total: number;
}

/**
 * One agency, as the admin detail page reads it. `agency` is the same row the
 * list renders, so both decisions keep working on it unchanged.
 */
export interface AgencyAdminDetail {
  agency: AgencyReviewItem;
  /** The manager's account, for the edit form; absent when nobody owns it. */
  ownerAccount?: ManagerAccount;
  /** The manager is a staff account: hand over by changing the manager, not by editing it. */
  ownerIsStaff: boolean;
  /** When the agency told us it has no website; absent = never asked. */
  websiteDeclinedAt?: string;
  members: AgencyMember[];
  tours: AgencyTourCounts;
  websiteSync: WebsiteSync | null;
}

export interface CreateAgencyPayload {
  name: string;
  phone?: string;
  licenseNumber?: string;
  website?: string;
  /** The agency agreed to us reading tours from `website`; typing it is not that. */
  crawlConsent?: boolean;
  /** Internal, staff-only — never shown to the agency. */
  notes?: string;
  owner: ManagerPayload;
}

/** The fields the create form reads back from `POST /agencies`. */
export interface CreatedAgency {
  id: number;
  name: string;
}

export interface ChangeStatusPayload {
  status: 'active' | 'suspended';
  reason: string;
}

/**
 * A decision about an address, never about the agency behind it. `tier0` is
 * what the server requires to approve — the operator asserting they opened the
 * site and looked — and `note` is what it requires to reject.
 */
export interface ReviewWebsitePayload {
  decision: 'approved' | 'rejected';
  tier0?: Tier0Result;
  note?: string;
  /** Omitted leaves the channel's current answer alone. */
  contentLanguage?: ChannelContentLanguage;
}

// --- crawl provisioning (mirrors extraction/provisioning on the API) ---

/**
 * Where one website stands on the road from "an agency gave us an address" to
 * "a crawler runs against it". Named states rather than booleans, because each
 * has a different next move — and three of them are facts this screen reports
 * without being allowed to change: consent is the agency's act, and a moved
 * address is a recovery decision, never an automatic re-aim.
 */
export type CrawlSetupState =
  | 'not-website'
  | 'no-consent'
  | 'review-pending'
  | 'review-rejected'
  | 'ready'
  | 'incomplete'
  | 'configured'
  | 'stale-link';

export interface WebsiteCrawlSetup {
  state: CrawlSetupState;
  channelId: number;
  agencyId: number;
  agencyName: string;
  url: string;
  crawlConsent: boolean;
  reviewStatus: WebsiteReviewStatus;
  target?: {
    id: number;
    name: string;
    baseUrl: string;
    siteKey: string;
    status: 'ready' | 'running' | 'error' | 'not_configured';
  };
  activeRecipe?: { id: number; version: number; status: string };
  schedule?: {
    cron: string;
    timezone: string;
    enabled: boolean;
    nextRunAt?: string;
  };
}

/** The recipe is the only thing asked for; everything else is derived server-side. */
export interface CrawlSetupPayload {
  spec: Record<string, unknown>;
  notes?: string;
}

/**
 * The states where the section still has an action to offer. Everything else
 * explains a blocking fact or reports what already exists.
 */
export const CRAWL_SETUP_ACTIONABLE: CrawlSetupState[] = [
  'ready',
  'incomplete',
];

export type StatusFilter = AgencyStatus | 'all';

/**
 * Admin-facing status wording. Not the same strings the agency sees
 * (`dashboard.agencyStatus`): that copy explains consequences to the agency,
 * this names a queue position for whoever is working through it.
 */
export const reviewStatusMeta: Record<
  AgencyStatus,
  { tone: string }
> = {
  pending: {
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
  },
  active: {
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  },
  suspended: {
    tone: 'bg-red-50 text-red-600 ring-red-100',
  },
};

/**
 * Website-decision wording. Deliberately not the same words as
 * `reviewStatusMeta`: an agency and an address are both "در انتظار بررسی" at
 * some point, and an operator reading two identical chips on one row cannot
 * tell which of the two questions is still open.
 */
export const websiteReviewMeta: Record<
  WebsiteReviewStatus,
  { tone: string }
> = {
  pending: {
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
  },
  approved: {
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  },
  rejected: {
    tone: 'bg-red-50 text-red-600 ring-red-100',
  },
};

/**
 * One selection, two questions. The chips stay in a single row because an
 * operator picks one position at a time, but they are grouped and divided:
 * `status` asks where an *agency* stands, `website-pending` asks which
 * *addresses* nobody has looked at — and the second list is mostly made of
 * agencies the first one calls done.
 *
 * `all` leads: this screen is the agency directory first. The pending queue is
 * one filter on it, not the page's whole job.
 */
export type QueueFilter = StatusFilter | 'website-pending';

export const QUEUE_FILTERS: {
  id: QueueFilter;
  group: 'agency' | 'website';
}[] = [
  { id: 'all', group: 'agency' },
  { id: 'pending', group: 'agency' },
  { id: 'active', group: 'agency' },
  { id: 'suspended', group: 'agency' },
  { id: 'website-pending', group: 'website' },
];

export const DEFAULT_QUEUE_FILTER: QueueFilter = 'all';

/** Reads `?filter=` back, falling back to the directory for anything unknown. */
export function parseQueueFilter(value: string | null): QueueFilter {
  return QUEUE_FILTERS.find((item) => item.id === value)?.id ?? DEFAULT_QUEUE_FILTER;
}

/** Something on this agency is still waiting for an operator's decision. */
export function hasOpenDecision(agency: AgencyReviewItem) {
  return (
    agency.status === 'pending' || agency.website?.reviewStatus === 'pending'
  );
}

/**
 * Staff naming the agency's owner. Mirrors `ChangeAgencyOwnerDto`: the manager
 * as at creation, and whether the previous owner stays on as a member.
 */
export type ChangeOwnerPayload = ManagerPayload & {
  keepPreviousOwner?: boolean;
};
