export enum AgencyStatus {
  /** Registered but not yet verified (license check pending — E4-1). */
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
}

/**
 * The Tier-0 acceptance checks an operator runs against an agency's website
 * before it enters extraction (docs/discovery/agency-site-standards.md §Tier 0).
 *
 * Five, not six: "recorded opt-in" is check #1 there, but the channel's own
 * `optIn` already answers it — asking an operator to re-assert what the system
 * knows invites them to tick it without looking.
 *
 * Codes here, Persian wording in the panel — the same split the Instagram
 * callback result codes use.
 */
export const TIER0_CHECKS = [
  'publicHtml',
  'stableUrls',
  'discoverableListing',
  'priceInText',
  'politeCrawling',
] as const;

export type Tier0Check = (typeof TIER0_CHECKS)[number];

/**
 * Website acceptance evidence, recorded on the channel at review time (E4-9).
 * JSON rather than its own entity, per the lean in
 * docs/engine/e4-agency-shell.md §8 — until it needs querying.
 */
export interface WebsiteReview {
  tier0: Record<Tier0Check, boolean>;
  /** ISO string, not a Date: it round-trips through JSON and comes back as one. */
  checkedAt: string;
}

/**
 * Where agency content comes from. Channels are provenance, not
 * architecture: every channel feeds the same tour store through the same
 * sink pattern (docs/engine/e1-extraction-engine.md §8).
 */
export enum AgencyChannelType {
  WEBSITE = 'website',
  TELEGRAM = 'telegram',
  INSTAGRAM = 'instagram',
  /** Packages forwarded to the dedicated bot (E1-5). */
  BOT = 'bot',
  /** Entered/edited in the panel form (E1-6). */
  MANUAL = 'manual',
}
