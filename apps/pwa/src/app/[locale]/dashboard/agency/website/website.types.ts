import { AgencyWebsite } from '../agency.types';

/**
 * The honest positions a website channel can be in. The server reports facts
 * (`crawlConsent`, `reviewStatus`, `linked`); the wording lives here, the same
 * split the Instagram callback codes use.
 *
 * `in-review` used to be inferred from `crawlConsent && !linked` — the absence
 * of a crawl target wearing the name of a review, while nothing anywhere was
 * actually queued. It now reads the operator's real decision (E4-10), which is
 * what splits the old single waiting state into three: still queued, accepted
 * and waiting on us, or needing a conversation.
 */
export type WebsiteState =
  | 'none'
  | 'awaiting-consent'
  | 'in-review'
  | 'approved'
  | 'needs-coordination'
  | 'linked'
  | 'paused';

/** A recorded website is never `none`, so callers holding one need no narrowing. */
export function websiteState(
  website: AgencyWebsite,
): Exclude<WebsiteState, 'none'>;
export function websiteState(website?: AgencyWebsite): WebsiteState;
export function websiteState(website?: AgencyWebsite): WebsiteState {
  if (!website) return 'none';

  // Consent first: it is the only one of the three the agency can act on, and a
  // state they can change belongs ahead of two they can only wait on.
  if (!website.crawlConsent)
    return website.linked ? 'paused' : 'awaiting-consent';

  // Then `linked`, which describes what is actually happening to their data —
  // their real question. It outranks the review deliberately: an operator who
  // rejects a site that is already crawling has created an internal
  // inconsistency, and the agency's card is the wrong place to surface it.
  if (website.linked) return 'linked';

  if (website.reviewStatus === 'approved') return 'approved';
  if (website.reviewStatus === 'rejected') return 'needs-coordination';
  return 'in-review';
}

/**
 * Tone per state — the *only* thing about a state that isn't language.
 *
 * The wording (`label` and `body`) lives in `dashboard.websiteStates` in the
 * message catalogs. It used to live here as hardcoded Persian while the catalog
 * carried its own copy of the same labels, so the home screen and this surface
 * read the same state from two sources — and `/en` rendered Persian. One source
 * now: codes here, words in the catalog, the split §5 already uses everywhere
 * else.
 */
export const websiteStateTone: Record<Exclude<WebsiteState, 'none'>, string> = {
  'awaiting-consent': 'bg-slate-100 text-slate-600 ring-slate-200',
  'in-review': 'bg-amber-50 text-amber-700 ring-amber-100',
  approved: 'bg-sky-50 text-sky-700 ring-sky-100',
  'needs-coordination': 'bg-amber-50 text-amber-700 ring-amber-100',
  linked: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  paused: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export interface SetWebsitePayload {
  url: string;
  crawlConsent: boolean;
}

/** "We have no website", and its undo (E4-11). */
export interface SetWebsiteDeclinedPayload {
  declined: boolean;
}

/**
 * Catches the obvious typo before a round trip — nothing more. The server owns
 * what a valid address is (scheme, public host, length); keeping this rule
 * deliberately looser than that one is what stops the two from drifting apart.
 */
export const looksLikeUrl = (value: string) => /^\S+\.\S+$/.test(value.trim());
