/**
 * Where a sales partner stands with Monno (E10-1).
 *
 * The lifecycle is one-way into approval: `pending` and `rejected` are the
 * application states, `approved` and `suspended` the partnership states, and no
 * transition leads from the second pair back to the first. That is what makes
 * "has this partner ever been approved?" answerable from the status alone, so
 * the slug lock needs no column of its own — see {@link isSlugLocked}.
 */
export enum PartnerStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SUSPENDED = 'suspended',
}

/**
 * The review decisions an administrator may record, by current status.
 * Anything not listed answers `partner.invalid_transition`; in particular a
 * rejected application only re-enters review by its owner editing it.
 */
export const PARTNER_TRANSITIONS: Record<PartnerStatus, PartnerStatus[]> = {
  [PartnerStatus.PENDING]: [PartnerStatus.APPROVED, PartnerStatus.REJECTED],
  [PartnerStatus.APPROVED]: [PartnerStatus.SUSPENDED],
  [PartnerStatus.SUSPENDED]: [PartnerStatus.APPROVED],
  [PartnerStatus.REJECTED]: [],
};

/** Decisions the applicant will read, so they cannot be recorded without a note. */
export const NOTE_REQUIRED_STATUSES = [
  PartnerStatus.REJECTED,
  PartnerStatus.SUSPENDED,
];

/** The statuses whose owner may still edit their application. */
export const EDITABLE_PARTNER_STATUSES = [
  PartnerStatus.PENDING,
  PartnerStatus.REJECTED,
];

/**
 * The slug becomes a DNS label, so it is fixed once a storefront could exist.
 * Derived rather than stored: only an approval leaves the editable states, and
 * no transition ever returns to them.
 */
export const isSlugLocked = (status: PartnerStatus) =>
  !EDITABLE_PARTNER_STATUSES.includes(status);

/** Where a partner says it promotes. `other` covers anything with a URL. */
export enum PartnerChannelType {
  WEBSITE = 'website',
  INSTAGRAM = 'instagram',
  TELEGRAM = 'telegram',
  YOUTUBE = 'youtube',
  OTHER = 'other',
}

export interface PartnerChannel {
  type: PartnerChannelType;
  url: string;
}

export const PARTNER_CHANNELS_MIN = 1;
export const PARTNER_CHANNELS_MAX = 5;

export const PARTNER_SLUG_MIN = 3;
export const PARTNER_SLUG_MAX = 30;

/**
 * Lower-case letters and digits in hyphen-separated runs: no leading, trailing
 * or doubled hyphen. Length is checked separately so each failure keeps its own
 * validation rule.
 */
export const PARTNER_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Labels a partner may never hold under the storefront parent host: platform
 * hosts, and names that would pass a storefront off as a monno function
 * (docs/discovery/partner-tour-sales.md §Decisions of record, item 2). Every
 * existing parent-domain DNS label belongs here too: a specific record wins
 * over the `*` wildcard, so that storefront would open the other service.
 */
export const RESERVED_PARTNER_SLUGS = [
  'www',
  'api',
  'admin',
  'app',
  'pay',
  'support',
  'mail',
  'staging',
  'help',
  'status',
  'static',
  'storage',
  'cdn',
  'monno',
  'veravoy',
  'drone',
  'portainer',
  'ci-v',
  's3',
  's3-dev',
  's3-v',
  'webmail',
  'iroonimarket',
] as const;

/** Applied before every slug check, so `Pay` is judged as `pay`. */
export const normalizePartnerSlug = (value: string) =>
  value.trim().toLowerCase();

/**
 * Why a slug cannot be used regardless of who else holds it, or null. The DTO
 * decorators enforce the same three constants; this is the form the live
 * availability check needs, which answers instead of refusing.
 */
export function partnerSlugProblem(slug: string): 'format' | 'reserved' | null {
  if (
    slug.length < PARTNER_SLUG_MIN ||
    slug.length > PARTNER_SLUG_MAX ||
    !PARTNER_SLUG_PATTERN.test(slug)
  ) {
    return 'format';
  }
  if ((RESERVED_PARTNER_SLUGS as readonly string[]).includes(slug)) {
    return 'reserved';
  }
  return null;
}

export const PARTNER_PAGE_SIZE = 20;
