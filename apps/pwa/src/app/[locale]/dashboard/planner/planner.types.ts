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
  | 'feature_disabled'
  | 'no_connection'
  | 'token_invalid'
  | 'quota_exceeded'
  | 'media_unreachable'
  | 'container_failed'
  | 'publish_rejected'
  | 'agency_suspended'
  | 'interrupted'
  | 'proxy_unavailable'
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

/** What is missing from an armed draft. A code — the caller does the wording. */
export type AutoReplyProblem = 'keyword' | 'message';

/**
 * The client-side half of the same rule the API enforces: an armed post with
 * nothing to match or nothing to say would show "replying automatically" and
 * answer no one. Returns what is missing, or null when the draft is fine.
 *
 * Read through `usePlannerText().autoReplyIssue` by everything that shows it —
 * the form and both modals' toasts — so one code has one sentence.
 */
export function autoReplyProblem(
  draft: AutoReplyDraft,
): AutoReplyProblem | null {
  if (!draft.autoReplyEnabled) return null;
  if (!draft.autoReplyKeyword.trim()) return 'keyword';
  if (!draft.autoReplyMessage.trim()) return 'message';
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
 * How each status is painted. Only the colours live here — the word itself is a
 * translated string, read through `usePlannerText().statusLabel`, so the same
 * status reads «زمان‌بندی‌شده» or "Scheduled" without a second table.
 */
export const postStatusMeta: Record<
  ScheduledPostStatus,
  { tone: string; chip: string }
> = {
  draft: {
    tone: 'bg-slate-50 text-slate-600 ring-slate-200',
    chip: 'bg-slate-100 text-slate-600',
  },
  scheduled: {
    tone: 'bg-sky-50 text-sky-700 ring-sky-100',
    chip: 'bg-sky-50 text-sky-700 ring-1 ring-sky-100',
  },
  publishing: {
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
    chip: 'bg-amber-50 text-amber-700 ring-1 ring-amber-100',
  },
  published: {
    tone: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    chip: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
  },
  failed: {
    tone: 'bg-red-50 text-red-700 ring-red-100',
    chip: 'bg-red-50 text-red-700 ring-1 ring-red-100',
  },
  canceled: {
    tone: 'bg-slate-50 text-slate-500 ring-slate-200',
    chip: 'bg-slate-100 text-slate-500',
  },
};

/**
 * The two shapes of one planner month. Kept in the URL rather than in state:
 * the calendar answers *when* the gaps are and the list answers *what* exists,
 * and either one can be the answer worth linking to or coming back to.
 */
export type PlannerView = 'calendar' | 'list';

/** The list's status scope; absent means every status. */
export type PlannerStatusFilter = 'scheduled' | 'published' | 'failed';

/** Ordered as an agency reads them: what is coming, what went out, what broke. */
export const plannerStatusFilters: PlannerStatusFilter[] = [
  'scheduled',
  'published',
  'failed',
];

/** A post the agency still owns: it can be edited, moved or withdrawn. */
export function isEditable(post: ScheduledPost): boolean {
  return (
    post.status === 'draft' ||
    post.status === 'scheduled' ||
    post.status === 'failed'
  );
}

// --- Scheduling time ---------------------------------------------------------
//
// Everything is stored UTC and composed/rendered in **the viewer's own zone**,
// supplied by `useViewerTimeZone()` and threaded through every helper below.
//
// This replaced a fixed `Asia/Tehran` (2026-08-17). The zone is a parameter
// rather than a module constant because the server cannot know it: it has to
// come from the browser, and a module-level read would desync server HTML from
// the hydration pass. Nothing downstream stores a wall clock — `composeInstant`
// converts to a UTC instant at the single point of entry — so only the
// interpretation of a picked hour and the rendering of a stored one change.

/** Reads an instant as `tz` wall-clock, for the calendar helpers to work on. */
export function zoned(value: Date | string, tz: string): TZDate {
  return TZDate.tz(
    tz,
    typeof value === 'string' ? new Date(value).getTime() : value.getTime(),
  );
}

export function zonedNow(tz: string): TZDate {
  return TZDate.tz(tz, Date.now());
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
 * 24-hour window in `tz` a given instant falls in — so pinning the key to one
 * system removes any chance of the grid and the posts bucketing under
 * different labels mid-render.
 *
 * Callers must pass the same `tz` they render with, or a post lands in a cell
 * the grid drew for a different day.
 */
export function dayKey(value: Date | string, tz: string): string {
  return formatGregorian(zoned(value, tz), 'yyyy-MM-dd');
}

// Display goes through `Intl`, which picks the calendar from the locale by
// itself: `fa` renders Jalali (`۱۹ مرداد ۱۴۰۵`) and `en` renders Gregorian
// (`10 August 2026`). No calendar branching is needed for formatting.

/** `۲۱:۳۰` / `21:30` — the hour the viewer thinks in. */
export function formatSlotTime(
  value: Date | string,
  locale: Locale,
  tz: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: tz,
  }).format(new Date(typeof value === 'string' ? value : value.getTime()));
}

/** `۱۹ مرداد ۱۴۰۵` / `10 August 2026` */
export function formatSlotDate(
  value: Date | string,
  locale: Locale,
  tz: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: tz,
  }).format(new Date(typeof value === 'string' ? value : value.getTime()));
}

export function formatSlotDateTime(
  value: Date | string,
  locale: Locale,
  tz: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: tz,
  }).format(new Date(typeof value === 'string' ? value : value.getTime()));
}

/** `HH:mm` for a `<input type="time">` seeded from an existing slot. */
export function slotTimeValue(value: Date | string, tz: string): string {
  const at = zoned(value, tz);
  return `${String(at.getHours()).padStart(2, '0')}:${String(
    at.getMinutes(),
  ).padStart(2, '0')}`;
}

/**
 * Combine a picked day with a `HH:mm` and get the UTC instant that pair means
 * **in `tz`**. This is the single place the conversion happens; nothing
 * downstream has to know about zones, and nothing but UTC is ever persisted.
 */
export function composeInstant(day: Date, time: string, tz: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const at = zoned(day, tz);

  return new Date(
    TZDate.tz(
      tz,
      at.getFullYear(),
      at.getMonth(),
      at.getDate(),
      hours || 0,
      minutes || 0,
      0,
    ).getTime(),
  );
}

/** A sensible hour to plan for rather than "right now, but tomorrow". */
export const DEFAULT_COMPOSE_TIME = '20:00';

/**
 * The slot compose should open on — always still in the future, in `tz`.
 *
 * A day picked on the calendar is kept and simply gets the default hour, which
 * is what makes the day cell a date picker. Only a slot that has already gone
 * by rolls forward a day: composing at 22:00 used to open on today at 20:00 and
 * present a dead submit button whose explanation was a screen away.
 */
export function nextComposeSlot(
  preferredDay: Date | null | undefined,
  tz: string,
): {
  day: TZDate;
  time: string;
} {
  const at = zoned(preferredDay ?? zonedNow(tz), tz);
  const midnight = (dayOfMonth: number) =>
    TZDate.tz(tz, at.getFullYear(), at.getMonth(), dayOfMonth, 0, 0, 0);

  const day = midnight(at.getDate());

  return {
    // `getDate() + 1` overflows into the next month on its own.
    day:
      composeInstant(day, DEFAULT_COMPOSE_TIME, tz).getTime() > Date.now()
        ? day
        : midnight(at.getDate() + 1),
    time: DEFAULT_COMPOSE_TIME,
  };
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
export function monthGrid(
  viewMonth: Date,
  locale: Locale,
  tz: string,
): TZDate[] {
  const { startOfMonth, addDays, eachDayOfInterval } = calendarFns(locale);
  const start0 = weekStartsOn(locale);

  const first = startOfMonth(zoned(viewMonth, tz));
  const start = addDays(first, -((first.getDay() - start0 + 7) % 7));

  return eachDayOfInterval({ start, end: addDays(start, 41) }) as TZDate[];
}

export function shiftMonth(
  viewMonth: Date,
  delta: number,
  locale: Locale,
  tz: string,
): TZDate {
  return calendarFns(locale).addMonths(zoned(viewMonth, tz), delta) as TZDate;
}
