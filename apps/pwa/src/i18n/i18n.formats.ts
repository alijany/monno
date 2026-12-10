import type { Formats } from 'next-intl';

/**
 * Shared format presets, so a date rendered in the dashboard and the same date
 * on a public page cannot drift apart. Reference them by name:
 *
 *   const format = useFormatter();
 *   format.dateTime(tour.departsAt, 'short');
 *   format.number(tour.price, 'integer');
 *
 * These resolve through `Intl` against the active locale, which is what makes
 * `fa-IR` emit Persian digits without any per-call handling.
 */
export const formats = {
  dateTime: {
    short: {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    },
    long: {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      weekday: 'long',
    },
    /**
     * Day and month, no year — trip dates, which are read within their own
     * season and where the year is noise (`۱۴ شهریور` / `5 September`).
     */
    dayMonth: {
      day: 'numeric',
      month: 'long',
    },
    /**
     * `dayMonth` with the weekday — a departure picked on a calendar, which an
     * agency checks against its schedule by the day of the week
     * (`یکشنبه ۲۲ آذر` / `Sunday, 13 December`).
     */
    dayMonthWeekday: {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    },
    /** Full date, no weekday — document revision dates, timestamps in prose. */
    full: {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    },
    time: {
      hour: '2-digit',
      minute: '2-digit',
    },
    /**
     * Date *and* clock time — operational timestamps (a crawl run, a next
     * scheduled fire) where "which day" alone answers nothing: two runs six
     * hours apart are the same date and a different fact.
     */
    stamp: {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  },
  number: {
    /** Whole units — prices are stored in Toman and never shown with decimals. */
    integer: {
      maximumFractionDigits: 0,
    },
    percent: {
      style: 'percent',
      maximumFractionDigits: 0,
    },
  },
} satisfies Formats;
