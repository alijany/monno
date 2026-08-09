import { AgencyWebsite } from '../agency/agency.types';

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

interface WebsiteStateCopy {
  label: string;
  tone: string;
  /**
   * What is true right now. Never a promise about listing: submitting a site
   * puts it in a queue, and a recipe still has to be written by hand before a
   * single tour appears (docs/engine/e4-agency-shell.md §9.2).
   */
  body: string;
}

export const websiteStateMeta: Record<
  Exclude<WebsiteState, 'none'>,
  WebsiteStateCopy
> = {
  'awaiting-consent': {
    label: 'بدون اجازهٔ خواندن',
    tone: 'bg-slate-100 text-slate-600 ring-slate-200',
    body: 'آدرس سایت شما ثبت شده، اما اجازهٔ خواندن تورها را نداده‌اید. تا وقتی این اجازه خاموش است، هیچ اطلاعاتی از سایت شما خوانده نمی‌شود.',
  },
  'in-review': {
    label: 'در حال بررسی',
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
    body: 'وب‌سایت شما در فهرست بررسی قرار گرفت. همکاران ما سایت را باز می‌کنند و بررسی می‌کنند. تا آن زمان تورها به‌صورت خودکار خوانده نمی‌شود.',
  },
  approved: {
    // Says the review is done and nothing more. Setting up extraction is a
    // hand-written recipe on our side (docs/engine/e4-agency-shell.md §9.2), so
    // this must not turn "accepted" into a promise about when tours appear.
    label: 'تأیید شده',
    tone: 'bg-sky-50 text-sky-700 ring-sky-100',
    body: 'وب‌سایت شما بررسی و تأیید شد. مرحلهٔ بعد، راه‌اندازی خواندن خودکار تورهاست که کار تیم ماست و در نوبت انجام قرار دارد. تا آن زمان تورها به‌صورت خودکار خوانده نمی‌شود و می‌توانید آن‌ها را دستی ثبت کنید.',
  },
  'needs-coordination': {
    /**
     * What the agency sees when Tier-0 didn't pass. Deliberately not a verdict:
     * the standards doc calls a failure "a lead, not a dead end", so this names
     * a next step and the paths that still work, and never shows the checklist
     * or the operator's internal note.
     */
    label: 'نیازمند هماهنگی',
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
    body: 'برای راه‌اندازی خواندن خودکار تورها از این سایت، نیاز به هماهنگی با شماست و همکاران ما تماس می‌گیرند. این مانع کار شما نیست — ثبت دستی تورها و انتشار در اینستاگرام مثل قبل کار می‌کند.',
  },
  linked: {
    label: 'متصل',
    // Deliberately does not claim tours are being read — whether that has
    // actually happened is a separate fact the card states from `lastCrawledAt`.
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    body: 'وب‌سایت شما به موتور تور ورَوی متصل شده است.',
  },
  paused: {
    label: 'متوقف‌شده',
    tone: 'bg-slate-100 text-slate-600 ring-slate-200',
    body: 'خواندن تورها از این وب‌سایت متوقف است، چون اجازهٔ خواندن را خاموش کرده‌اید. هر زمان بخواهید می‌توانید دوباره آن را روشن کنید.',
  },
};

export interface SetWebsitePayload {
  url: string;
  crawlConsent: boolean;
}

/**
 * Catches the obvious typo before a round trip — nothing more. The server owns
 * what a valid address is (scheme, public host, length); keeping this rule
 * deliberately looser than that one is what stops the two from drifting apart.
 */
export const looksLikeUrl = (value: string) => /^\S+\.\S+$/.test(value.trim());

export const INVALID_URL_HINT = 'آدرس را کامل وارد کنید — مثل example.com';
