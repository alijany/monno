import { AgencyWebsite } from '../agency/agency.types';

/**
 * The four honest positions a website channel can be in. The server reports
 * facts (`crawlConsent`, `linked`); the wording lives here, the same split the
 * Instagram callback codes use.
 */
export type WebsiteState =
  | 'none'
  | 'awaiting-consent'
  | 'in-review'
  | 'linked'
  | 'paused';

/** A recorded website is never `none`, so callers holding one need no narrowing. */
export function websiteState(
  website: AgencyWebsite,
): Exclude<WebsiteState, 'none'>;
export function websiteState(website?: AgencyWebsite): WebsiteState;
export function websiteState(website?: AgencyWebsite): WebsiteState {
  if (!website) return 'none';
  if (!website.crawlConsent)
    return website.linked ? 'paused' : 'awaiting-consent';
  return website.linked ? 'linked' : 'in-review';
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
    body: 'وب‌سایت شما در فهرست بررسی قرار گرفت. همکاران ما سایت را بررسی می‌کنند و برای راه‌اندازی خواندن خودکار تورها با شما هماهنگ می‌شوند. تا آن زمان تورها به‌صورت خودکار خوانده نمی‌شود.',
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
