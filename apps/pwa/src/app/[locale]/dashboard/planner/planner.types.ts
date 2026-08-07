import { TZDate } from '@date-fns/tz';
import type { Locale } from '@/i18n/i18n.config';
import { calendarFns, weekStartsOn } from '@/i18n/i18n.util.calendar';
import { format as formatGregorian } from 'date-fns';

export type ScheduledPostStatus =
  | 'draft'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'canceled';

export type PublishFailureReason =
  | 'no_connection'
  | 'token_invalid'
  | 'quota_exceeded'
  | 'media_unreachable'
  | 'container_failed'
  | 'publish_rejected'
  | 'interrupted'
  | 'unknown';

export interface ScheduledPost {
  id: number;
  caption?: string;
  assetUrl: string;
  /** UTC instant; always rendered through the Tehran helpers below. */
  scheduledAt: string;
  status: ScheduledPostStatus;
  attemptCount: number;
  igMediaId?: string;
  permalink?: string;
  publishedAt?: string;
  failureReason?: PublishFailureReason;
  failureDetail?: string;
  failedAt?: string;
  tourId?: number;
  autoReplyEnabled: boolean;
  autoReplyKeyword?: string;
  autoReplyMessage?: string;
  /** DMs actually delivered for this post. */
  autoReplySentCount: number;
  createdAt: string;
}

/**
 * The "comment a word, get a DM" rule attached to a post.
 *
 * Sent whole on every save — the three fields only make sense together, and a
 * partial update is how a post ends up armed with a keyword and no message.
 */
export interface AutoReplyDraft {
  autoReplyEnabled: boolean;
  autoReplyKeyword: string;
  autoReplyMessage: string;
}

export const AUTO_REPLY_KEYWORD_MAX = 40;
export const AUTO_REPLY_MESSAGE_MAX = 900;

export function autoReplyDraftOf(post: ScheduledPost): AutoReplyDraft {
  return {
    autoReplyEnabled: post.autoReplyEnabled,
    autoReplyKeyword: post.autoReplyKeyword ?? '',
    autoReplyMessage: post.autoReplyMessage ?? '',
  };
}

export const emptyAutoReplyDraft: AutoReplyDraft = {
  autoReplyEnabled: false,
  autoReplyKeyword: '',
  autoReplyMessage: '',
};

/**
 * The client-side half of the same rule the API enforces: an armed post with
 * nothing to match or nothing to say would show "replying automatically" and
 * answer no one. Returns the sentence to show, or null when the draft is fine.
 */
export function autoReplyProblem(draft: AutoReplyDraft): string | null {
  if (!draft.autoReplyEnabled) return null;

  if (!draft.autoReplyKeyword.trim()) {
    return 'کلیدواژه‌ای که مخاطب باید کامنت کند را بنویسید.';
  }

  if (!draft.autoReplyMessage.trim()) {
    return 'متن پیامی که به مخاطب فرستاده می‌شود را بنویسید.';
  }

  return null;
}

export interface PlannerAccount {
  connected: boolean;
  username?: string;
  tokenExpiresAt?: string;
}

export interface PlannerQuota {
  used: number;
  cap: number;
}

export interface PlannerBoard {
  account: PlannerAccount;
  quota: PlannerQuota;
  posts: ScheduledPost[];
}

export interface CreateScheduledPostPayload {
  file: File;
  caption?: string;
  scheduledAt?: string;
  publishNow?: boolean;
  autoReply?: AutoReplyDraft;
}

/**
 * Numbers in the reader's own digits — `۱۲` under `fa`, `12` under `en`.
 *
 * Was hardcoded to `fa-IR`. Prefer `useFormatter().number()` in components;
 * this exists for the handful of call sites that only have a locale string.
 */
export const localeNum = (value: number, locale: Locale) =>
  value.toLocaleString(locale);

export const postStatusMeta: Record<
  ScheduledPostStatus,
  { label: string; tone: string; chip: string }
> = {
  draft: {
    label: 'پیش‌نویس',
    tone: 'bg-slate-50 text-slate-600 ring-slate-200',
    chip: 'bg-slate-100 text-slate-600',
  },
  scheduled: {
    label: 'زمان‌بندی‌شده',
    tone: 'bg-sky-50 text-sky-700 ring-sky-100',
    chip: 'bg-sky-50 text-sky-700 ring-1 ring-sky-100',
  },
  publishing: {
    label: 'در حال انتشار',
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
    chip: 'bg-amber-50 text-amber-700 ring-1 ring-amber-100',
  },
  published: {
    label: 'منتشر شد',
    tone: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    chip: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
  },
  failed: {
    label: 'ناموفق',
    tone: 'bg-red-50 text-red-700 ring-red-100',
    chip: 'bg-red-50 text-red-700 ring-1 ring-red-100',
  },
  canceled: {
    label: 'لغو شد',
    tone: 'bg-slate-50 text-slate-500 ring-slate-200',
    chip: 'bg-slate-100 text-slate-500',
  },
};

/**
 * One sentence the agency can act on per failure, plus the action itself. The
 * raw Meta error is kept on the row and shown as technical detail — useful, but
 * not an answer to "what do I do now".
 */
export const failureMeta: Record<
  PublishFailureReason,
  { title: string; hint: string }
> = {
  no_connection: {
    title: 'حساب اینستاگرام در لحظهٔ انتشار متصل نبود',
    hint: 'حساب را دوباره متصل کنید و سپس این پست را دوباره بفرستید.',
  },
  token_invalid: {
    title: 'اعتبار اتصال اینستاگرام تمام شده بود',
    hint: 'از صفحهٔ «حساب اینستاگرام» دوباره متصل شوید و پست را دوباره بفرستید.',
  },
  quota_exceeded: {
    title: 'سقف انتشار روزانهٔ اینستاگرام پر شده بود',
    hint: 'اینستاگرام روزانه ۱۰۰ پست از طریق API می‌پذیرد. فردا دوباره تلاش کنید.',
  },
  media_unreachable: {
    title: 'اینستاگرام نتوانست تصویر این پست را بردارد',
    hint: 'تصویر را با ابعاد و فرمت دیگری (JPG) دوباره بارگذاری کنید.',
  },
  container_failed: {
    title: 'اینستاگرام این پست را آماده نکرد',
    hint: 'کمی بعد دوباره بفرستید؛ اگر تکرار شد با پشتیبانی تماس بگیرید.',
  },
  publish_rejected: {
    title: 'اینستاگرام انتشار این پست را نپذیرفت',
    hint: 'متن پست را بررسی کنید و دوباره بفرستید.',
  },
  interrupted: {
    title: 'انتشار نیمه‌کاره ماند',
    hint: 'ابتدا صفحهٔ اینستاگرام خود را ببینید — ممکن است پست منتشر شده باشد. فقط اگر منتشر نشده، دوباره بفرستید.',
  },
  unknown: {
    title: 'انتشار این پست انجام نشد',
    hint: 'دوباره بفرستید؛ اگر باز هم نشد با پشتیبانی تماس بگیرید.',
  },
};

/** A post the agency still owns: it can be edited, moved or withdrawn. */
export function isEditable(post: ScheduledPost): boolean {
  return (
    post.status === 'draft' ||
    post.status === 'scheduled' ||
    post.status === 'failed'
  );
}

// --- Tehran time ------------------------------------------------------------
//
// Everything is stored UTC and shown in Tehran, deliberately *not* in the
// browser's zone: an agency composing from a laptop set to another timezone
// still means "۹ شب به وقت تهران", and a post that goes out at 9pm elsewhere is
// the wrong post at the wrong hour.

export const PLANNER_TZ = 'Asia/Tehran';

/** Reads an instant as Tehran wall-clock, for the calendar helpers to work on. */
export function tehran(value: Date | string): TZDate {
  return TZDate.tz(
    PLANNER_TZ,
    typeof value === 'string' ? new Date(value).getTime() : value.getTime(),
  );
}

export function tehranNow(): TZDate {
  return TZDate.tz(PLANNER_TZ, Date.now());
}

/**
 * The UTC instant, as `…Z`.
 *
 * **Always use this instead of `.toISOString()`** on anything that came out of
 * the Tehran helpers. `TZDate.toISOString()` renders the *zone-local* wall clock
 * with an offset (`2026-07-18T00:00:00.000+03:30`), not UTC — and that `+`
 * decodes to a space inside a query string, so the value reaches the API as
 * `…000 03:30` and fails ISO validation. Both halves of that trap are invisible
 * until a request 400s.
 */
export function utcIso(value: Date | string): string {
  return new Date(
    typeof value === 'string' ? value : value.getTime(),
  ).toISOString();
}

/**
 * Stable per-day key used to bucket posts into calendar cells.
 *
 * Deliberately **always Gregorian**, regardless of the display calendar. It is
 * an internal map key that is never shown, and both calendars agree on which
 * 24-hour Tehran window a given instant falls in — so pinning the key to one
 * system removes any chance of the grid and the posts bucketing under
 * different labels mid-render.
 */
export function dayKey(value: Date | string): string {
  return formatGregorian(tehran(value), 'yyyy-MM-dd');
}

// Display goes through `Intl`, which picks the calendar from the locale by
// itself: `fa` renders Jalali (`۱۹ مرداد ۱۴۰۵`) and `en` renders Gregorian
// (`10 August 2026`). No calendar branching is needed for formatting.

/** `۲۱:۳۰` / `21:30` — the hour an agency thinks in, always Tehran. */
export function formatTehranTime(value: Date | string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: PLANNER_TZ,
  }).format(new Date(typeof value === 'string' ? value : value.getTime()));
}

/** `۱۹ مرداد ۱۴۰۵` / `10 August 2026` */
export function formatTehranDate(value: Date | string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: PLANNER_TZ,
  }).format(new Date(typeof value === 'string' ? value : value.getTime()));
}

export function formatTehranDateTime(
  value: Date | string,
  locale: Locale,
): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: PLANNER_TZ,
  }).format(new Date(typeof value === 'string' ? value : value.getTime()));
}

/** `HH:mm` for a `<input type="time">` seeded from an existing slot. */
export function tehranTimeValue(value: Date | string): string {
  const at = tehran(value);
  return `${String(at.getHours()).padStart(2, '0')}:${String(
    at.getMinutes(),
  ).padStart(2, '0')}`;
}

/**
 * Combine a picked day with a `HH:mm` and get the UTC instant that pair means
 * **in Tehran**. This is the single place the conversion happens; nothing
 * downstream has to know about zones.
 */
export function composeInstant(day: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const at = tehran(day);

  return new Date(
    TZDate.tz(
      PLANNER_TZ,
      at.getFullYear(),
      at.getMonth(),
      at.getDate(),
      hours || 0,
      minutes || 0,
      0,
    ).getTime(),
  );
}

/**
 * The six-week grid for the month, in the locale's own calendar — a Jalali
 * month under `fa`, a Gregorian one otherwise.
 *
 * The month boundaries genuinely differ (Mordad 1st is not August 1st), so the
 * arithmetic has to come from the matching date-fns build; `Intl` cannot do it.
 *
 * `getDay()` is 0=Sunday, so `(getDay() - weekStart + 7) % 7` is the column a
 * day falls in for a week opening on `weekStart`. The `% 7` matters: without it
 * a month whose first day *is* the opening weekday would start the grid a full
 * week early, pushing the month down and wasting the top row.
 */
export function monthGrid(viewMonth: Date, locale: Locale): TZDate[] {
  const { startOfMonth, addDays, eachDayOfInterval } = calendarFns(locale);
  const start0 = weekStartsOn(locale);

  const first = startOfMonth(tehran(viewMonth));
  const start = addDays(first, -((first.getDay() - start0 + 7) % 7));

  return eachDayOfInterval({ start, end: addDays(start, 41) }) as TZDate[];
}

export function shiftMonth(
  viewMonth: Date,
  delta: number,
  locale: Locale,
): TZDate {
  return calendarFns(locale).addMonths(tehran(viewMonth), delta) as TZDate;
}
