'use client';

import { useViewerTimeZone } from '@/i18n/i18n.hook.viewer-time-zone';
import { cn } from '@/libs/style/style.util.helpers';
import { useFormatter, useTranslations } from 'next-intl';
import { LeadWorkState, WORK_STATE_TONES } from './leads.types';

/**
 * Lead dates in the viewer's own zone — the same zone the follow-up views use
 * to decide where "today" ends, so a time on screen and the list it appears in
 * never disagree about which day it belongs to.
 */
export function useLeadTime() {
  const t = useTranslations('dashboard.leads.due');
  const format = useFormatter();
  const timeZone = useViewerTimeZone();

  const dateTime = (value: string | Date) =>
    format.dateTime(new Date(value), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    });

  const date = (value: string | Date) =>
    format.dateTime(new Date(value), { dateStyle: 'medium', timeZone });

  /** "Due 12 Nov, 10:30", or "By end of 12 Nov" for a day-only action. */
  const due = (value: string, allDay: boolean) =>
    allDay ? t('allDay', { date: date(value) }) : t('at', { time: dateTime(value) });

  return { timeZone, dateTime, date, due };
}

export function WorkStateChip({ state }: { state: LeadWorkState | null }) {
  const t = useTranslations('dashboard.leads.workState');
  if (!state) return null;

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium',
        WORK_STATE_TONES[state],
      )}
    >
      {t(state)}
    </span>
  );
}
