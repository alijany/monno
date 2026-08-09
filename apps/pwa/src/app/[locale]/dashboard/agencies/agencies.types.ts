import { AgencyStatus } from '../agency/agency.types';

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
  label: string;
  hint: string;
}[] = [
  {
    key: 'publicHtml',
    label: 'صفحه‌های تور بدون ورود و به‌صورت HTML عمومی در دسترس است',
    hint: 'دیوار ورود یا بلاک‌کردن ما مردود است. سایتی که فقط با جاوااسکریپت رندر می‌شود مردود نیست — فقط فعلاً در صف می‌ماند.',
  },
  {
    key: 'stableUrls',
    label: 'هر تور یک آدرس ثابت دارد',
    hint: 'اگر آدرس تور بین دو خزش عوض شود، دنبال‌کردن تغییرات همان تور ممکن نیست.',
  },
  {
    key: 'discoverableListing',
    label: 'فهرست قابل کشف دارد',
    hint: 'دسته‌بندی، آرشیو یا نقشهٔ سایت — هر چیزی که تورها را فهرست کند. آدرس‌ها را حدس نمی‌زنیم.',
  },
  {
    key: 'priceInText',
    label: 'قیمت و مقصد در متن صفحه آمده است',
    hint: 'الگوی روشن «قیمت تماس بگیرید» هم قبول است. قیمتی که فقط داخل عکس است، خوانده نمی‌شود.',
  },
  {
    key: 'politeCrawling',
    label: 'خزش با فاصلهٔ مؤدبانه را تحمل می‌کند',
    hint: 'محدودکردن هجوم درخواست‌ها اشکالی ندارد؛ بلاک‌کردن درخواست‌های آهسته و فاصله‌دار نه.',
  },
];

/** Where the operator's acceptance decision on an address stands (E4-10). */
export type WebsiteReviewStatus = 'pending' | 'approved' | 'rejected';

export interface AgencyReviewWebsite {
  /** Channel id — what a decision is recorded against. */
  id: number;
  url: string;
  crawlConsent: boolean;
  consentAt?: string;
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

export interface AgencyReviewItem {
  id: number;
  name: string;
  status: AgencyStatus;
  phone?: string;
  licenseNumber?: string;
  notes?: string;
  /** False for the agencies E1 created admin-side, before self-signup existed. */
  hasOwner: boolean;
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
}

export type StatusFilter = AgencyStatus | 'all';

/**
 * Admin-facing status wording. Not the same strings the agency sees
 * (`agencyStatusMeta`): that copy explains consequences to the agency, this
 * names a queue position for whoever is working through it.
 */
export const reviewStatusMeta: Record<
  AgencyStatus,
  { label: string; tone: string }
> = {
  pending: {
    label: 'در انتظار بررسی',
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
  },
  active: {
    label: 'فعال',
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  },
  suspended: {
    label: 'معلق',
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
  { label: string; tone: string }
> = {
  pending: {
    label: 'وب‌سایت بررسی‌نشده',
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
  },
  approved: {
    label: 'وب‌سایت تأیید شده',
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  },
  rejected: {
    label: 'وب‌سایت رد شده',
    tone: 'bg-red-50 text-red-600 ring-red-100',
  },
};

/**
 * One selection, two queues. The chips stay in a single row because an
 * operator picks one position at a time, but they are grouped and divided:
 * `status` asks who is waiting to be *activated*, `website-pending` asks which
 * *addresses* nobody has looked at — and the second list is mostly made of
 * agencies the first one calls done.
 */
export type QueueFilter = StatusFilter | 'website-pending';

export const QUEUE_FILTERS: {
  id: QueueFilter;
  label: string;
  group: 'agency' | 'website';
}[] = [
  { id: 'pending', label: 'در انتظار بررسی', group: 'agency' },
  { id: 'active', label: 'فعال', group: 'agency' },
  { id: 'suspended', label: 'معلق', group: 'agency' },
  { id: 'all', label: 'همه', group: 'agency' },
  { id: 'website-pending', label: 'وب‌سایت‌های بررسی‌نشده', group: 'website' },
];

/** "۳ روز پیش" — how long an agency has been waiting is the queue's real signal. */
export function waitedFor(createdAt: string): string {
  const days = Math.floor(
    (Date.now() - new Date(createdAt).getTime()) / 86_400_000,
  );

  if (days <= 0) return 'امروز';
  if (days === 1) return 'دیروز';
  return `${days.toLocaleString('fa-IR')} روز پیش`;
}
