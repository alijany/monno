import { BUSINESS_TIME_ZONE } from '@/i18n/i18n.config';
import { TZDate } from '@date-fns/tz';
import { addDays, startOfDay } from 'date-fns';
import { LeadSummary, LeadWorkState } from './leads.types';

/**
 * The calendar molecule draws its days in the business zone, so a picked day
 * is read back there as a date label (year, month, day) and then placed in
 * the viewer's own zone — the day the viewer clicked is the day they meant.
 */
function pickedDay(day: Date) {
  const label = TZDate.tz(BUSINESS_TIME_ZONE, day.getTime());
  return [label.getFullYear(), label.getMonth(), label.getDate()] as const;
}

/** A picked day plus "HH:mm", as an instant in the viewer's zone. */
export function instantAt(day: Date, time: string, timeZone: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(
    TZDate.tz(timeZone, ...pickedDay(day), hours || 0, minutes || 0).getTime(),
  );
}

/** The last millisecond of a picked day in the viewer's zone — an all-day due. */
export function endOfPickedDay(day: Date, timeZone: string): Date {
  return new Date(
    TZDate.tz(timeZone, ...pickedDay(day), 23, 59, 59, 999).getTime(),
  );
}

/** When the viewer's next day begins. */
export function startOfTomorrow(now: Date, timeZone: string): Date {
  return new Date(
    startOfDay(addDays(TZDate.tz(timeZone, now.getTime()), 1)).getTime(),
  );
}

/**
 * The last `days` calendar days including today, in the viewer's zone, as a
 * `[from, to)` pair of instants: midnight of the first day up to the next
 * midnight after today.
 */
export function lastDays(days: number, now: Date, timeZone: string) {
  const today = startOfDay(TZDate.tz(timeZone, now.getTime()));
  return {
    from: new Date(addDays(today, 1 - days).getTime()),
    to: new Date(addDays(today, 1).getTime()),
  };
}

/** Two picked calendar days as `[from, to)`: the first day's start to the day after the last. */
export function pickedDays(first: Date, last: Date, timeZone: string) {
  const from = instantAt(first, '00:00', timeZone);
  return {
    from,
    to: startOfTomorrow(instantAt(last, '00:00', timeZone), timeZone),
  };
}

/**
 * The state a row marks, using the API's own rule: overdue once the due
 * instant has passed, due today until the viewer's midnight, never either for
 * a closed lead or an undated action.
 */
export function workState(
  lead: Pick<LeadSummary, 'status' | 'nextAction'>,
  now: Date,
  timeZone: string,
): LeadWorkState | null {
  if (lead.status === 'closed') return 'closed';
  const due = lead.nextAction?.dueAt;
  if (!due) return null;
  const at = new Date(due).getTime();
  if (at < now.getTime()) return 'overdue';
  if (at < startOfTomorrow(now, timeZone).getTime()) return 'due_today';
  return null;
}

/**
 * The calendar molecule's value for the day an instant falls on in the
 * viewer's zone — the inverse of {@link pickedDay}, for opening a form on an
 * existing date and for bounding which days are selectable.
 *
 * It must stay a business-zone `TZDate`: the molecule keys, compares and
 * bounds its days in that zone, and a plain `Date` would be read in the
 * browser's zone instead — off by a day for any viewer outside it.
 */
export function calendarDayOf(instant: Date, timeZone: string): Date {
  const local = TZDate.tz(timeZone, instant.getTime());
  return TZDate.tz(
    BUSINESS_TIME_ZONE,
    local.getFullYear(),
    local.getMonth(),
    local.getDate(),
  );
}

/** "HH:mm" of an instant in the viewer's zone. */
export function timeOf(instant: Date, timeZone: string): string {
  const local = TZDate.tz(timeZone, instant.getTime());
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(local.getHours())}:${pad(local.getMinutes())}`;
}
