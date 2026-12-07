import type { PricingSettings } from '@/components/pricing-settings/pricing-settings.types';
import { AgencyRole } from './members/members.types';

export type AgencyStatus = 'pending' | 'active' | 'suspended';

/** The agency's website channel (E4-8). Optional, and stays optional. */
export interface AgencyWebsite {
  url: string;
  /** Permission to read tours from the site — separate from having given us the address. */
  crawlConsent: boolean;
  consentAt?: string;
  /**
   * Our acceptance decision on this address (E4-10). The position only — the
   * Tier-0 checks and the operator's note are never sent to the agency.
   */
  reviewStatus: 'pending' | 'approved' | 'rejected';
  /** Whether the site is wired into the tour engine yet. Consent alone doesn't list tours. */
  linked: boolean;
  /** Absent while linked-but-never-run — being wired up produced nothing yet. */
  lastCrawledAt?: string;
  /** Tours ingested from this site so far. */
  tourCount: number;
}

export interface MyAgency extends PricingSettings {
  id: number;
  name: string;
  status: AgencyStatus;
  phone?: string;
  licenseNumber?: string;
  /** Recorded when the Instagram account is connected, not typed by hand. */
  instagramHandle?: string;
  website?: AgencyWebsite;
  /**
   * The agency answered "we have no website" (E4-11). Distinct from `website`
   * being absent, which only means unanswered — the home screen needs the two
   * apart to know whether it may stop offering.
   */
  websiteDeclined: boolean;
  createdAt: string;
}

/**
 * What the caller is inside this agency, and what that lets them do.
 *
 * The panel hides controls by **permission string**, never by comparing roles:
 * the API decides what a role can do, and a second copy of those rules here is
 * a second place for them to be wrong.
 */
export interface MyMembership {
  role: AgencyRole;
  permissions: AgencyPermission[];
}

export type AgencyPermission =
  | 'agency:read'
  | 'agency:update'
  | 'channel:manage'
  | 'instagram:connect'
  | 'tour:write'
  | 'post:write'
  | 'lead:write'
  | 'booking:write'
  | 'feature-interest:write'
  | 'partner-offer:write'
  | 'member:read'
  | 'member:manage';

export interface MyAgencyResponse {
  agency: MyAgency | null;
  /** Null before the account belongs to any agency. */
  membership: MyMembership | null;
}

export const can = (
  membership: MyMembership | null | undefined,
  permission: AgencyPermission,
) => !!membership?.permissions.includes(permission);

/**
 * One agency the caller may act for, as the shell's switcher renders it. The
 * ids are already on `/auth/profile`; this endpoint supplies the names, so it
 * is never on the critical path of the first paint.
 */
export interface AgencyMembership {
  agencyId: number;
  name: string;
  status: AgencyStatus;
  role: AgencyRole;
}

export interface AgencyMembershipsResponse {
  items: AgencyMembership[];
}

export interface UpsertAgencyPayload {
  name: string;
  phone?: string;
  licenseNumber?: string;
}

/**
 * Signup carries the website address too — onboarding is the cheapest moment to
 * ask. The *address only* (E4-11): consent to read it is granted separately, on
 * the website surface where the agency has been told what reading means. And
 * afterwards the address itself moves to its own endpoint, so that editing
 * identity can never change either as a side effect.
 */
export interface CreateAgencyPayload extends UpsertAgencyPayload {
  website?: string;
}

/**
 * Status color, keyed the same way as the `dashboard.agencyStatus` translation
 * namespace that supplies the label/hint copy — this only carries the tone
 * classes, since those aren't translatable content.
 */
export const agencyStatusTone: Record<AgencyStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-100',
  active: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  suspended: 'bg-red-50 text-red-600 ring-red-100',
};
