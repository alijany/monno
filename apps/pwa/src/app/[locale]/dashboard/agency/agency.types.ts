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

export interface MyAgency {
  id: number;
  name: string;
  status: AgencyStatus;
  phone?: string;
  licenseNumber?: string;
  /** Recorded when the Instagram account is connected, not typed by hand. */
  instagramHandle?: string;
  website?: AgencyWebsite;
  createdAt: string;
}

export interface MyAgencyResponse {
  agency: MyAgency | null;
}

export interface UpsertAgencyPayload {
  name: string;
  phone?: string;
  licenseNumber?: string;
}

/**
 * Signup carries the website too — onboarding is the cheapest moment to ask.
 * Afterwards it moves to its own endpoint so that editing identity can never
 * change crawl consent as a side effect.
 */
export interface CreateAgencyPayload extends UpsertAgencyPayload {
  website?: string;
  websiteCrawlConsent?: boolean;
}

/**
 * Status is stated, not hidden. A `pending` agency's tours are not listed
 * publicly (only ACTIVE agencies are — docs/engine/e7-public-site.md §2), and
 * an agency that doesn't know that would think the product is broken.
 */
export const agencyStatusMeta: Record<
  AgencyStatus,
  { label: string; hint: string; tone: string }
> = {
  pending: {
    label: 'در انتظار تأیید',
    hint: 'تا زمان تأیید، تورهای شما در صفحهٔ عمومی نمایش داده نمی‌شود. سایر بخش‌های پنل فعال است.',
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
  },
  active: {
    label: 'تأییدشده',
    hint: 'تورهای شما در صفحهٔ عمومی ورَوی نمایش داده می‌شود.',
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  },
  suspended: {
    label: 'معلق',
    hint: 'حساب آژانس شما موقتاً معلق است. با پشتیبانی تماس بگیرید.',
    tone: 'bg-red-50 text-red-600 ring-red-100',
  },
};
