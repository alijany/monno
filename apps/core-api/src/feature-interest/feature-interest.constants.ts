/**
 * The future Instagram capabilities an agency can say it needs
 * (docs/engine/e4-agency-shell.md §Agency feature-demand evidence). A fixed
 * list: each key is a capability the founder may later activate, and a request
 * is expressed interest — never a connection, a permission or a date.
 */
export enum FeatureInterestKey {
  SCHEDULED_PUBLISHING = 'scheduled_publishing',
  MANUAL_INSTAGRAM_INBOX = 'manual_instagram_inbox',
  COMMENT_TO_DM = 'comment_to_dm',
}

/** Display order everywhere the three appear together. */
export const FEATURE_INTEREST_KEYS: readonly FeatureInterestKey[] = [
  FeatureInterestKey.SCHEDULED_PUBLISHING,
  FeatureInterestKey.MANUAL_INSTAGRAM_INBOX,
  FeatureInterestKey.COMMENT_TO_DM,
];

/** The agency's current answer. Withdrawn stays as history, not as a request. */
export enum FeatureInterestState {
  INTERESTED = 'interested',
  WITHDRAWN = 'withdrawn',
}

/** Self-reported willingness to try it first. Unspecified is unknown, not "no". */
export enum FeatureInterestPilot {
  UNSPECIFIED = 'unspecified',
  INTERESTED = 'interested',
  NOT_NOW = 'not_now',
}

/** The platform team's follow-up, owned by admins only. */
export enum FeatureInterestFollowUp {
  NEW = 'new',
  CONTACTED = 'contacted',
  CLOSED = 'closed',
}

export const FEATURE_INTEREST_PROBLEM_MAX = 1000;
export const FEATURE_INTEREST_WORKLOAD_MAX = 500;
export const FEATURE_INTEREST_ADMIN_NOTE_MAX = 1000;
export const FEATURE_INTEREST_PAGE_SIZE = 20;
