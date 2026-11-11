'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import {
  IconCalendarMonth,
  IconChevronLeft,
  IconChevronRight,
  IconList,
} from '@tabler/icons-react';
import { formatMonthHeading } from '@/i18n/i18n.util.calendar';
import { useLocale, useTranslations } from 'next-intl';
import { PlannerView, shiftMonth, zoned, zonedNow } from './planner.types';
import { useViewerTimeZone } from '@/i18n/i18n.hook.viewer-time-zone';

/**
 * The one row that owns "which month" and "which shape" for both planner views.
 *
 * It lives above the view rather than inside the calendar because the list is
 * the same month seen differently: month arrows that only existed on the
 * calendar would strand a list reader in whichever month they arrived in.
 */
export function PlannerMonthBar({
  viewMonth,
  onChangeMonth,
  view,
  onChangeView,
}: {
  viewMonth: Date;
  onChangeMonth: (next: Date) => void;
  view: PlannerView;
  onChangeView: (next: PlannerView) => void;
}) {
  const t = useTranslations('dashboard.planner');
  // The month arrows say the same thing as every other calendar in the app, so
  // they read from the shared namespace rather than a planner-only copy.
  const tCalendar = useTranslations('calendar');
  const locale = useLocale();
  const tz = useViewerTimeZone();

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-label={tCalendar('prevMonth')}
          onClick={() => onChangeMonth(shiftMonth(viewMonth, -1, locale, tz))}
        >
          {/* "Previous" points toward the start of the line, which flips with
              the writing direction. */}
          <IconChevronRight className="size-5 ltr:hidden" />
          <IconChevronLeft className="size-5 rtl:hidden" />
        </Button>
        <h2 className="min-w-32 text-center font-bold text-slate-900">
          {formatMonthHeading(locale, zoned(viewMonth, tz))}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          aria-label={tCalendar('nextMonth')}
          onClick={() => onChangeMonth(shiftMonth(viewMonth, 1, locale, tz))}
        >
          <IconChevronLeft className="size-5 ltr:hidden" />
          <IconChevronRight className="size-5 rtl:hidden" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="border-slate-200 text-slate-600 hover:bg-slate-50"
          onClick={() => onChangeMonth(zonedNow(tz))}
        >
          {t('calendar.thisMonth')}
        </Button>

        {/* Two shapes of one month, so a switch rather than navigation — the
            same `aria-pressed` pill `my-tours` filters use. */}
        <div
          className="flex items-center gap-1 rounded-full bg-slate-100 p-1"
          role="group"
          aria-label={t('views.label')}
        >
          <ViewPill
            isActive={view === 'calendar'}
            onClick={() => onChangeView('calendar')}
            icon={<IconCalendarMonth className="size-4" />}
            label={t('views.calendar')}
          />
          <ViewPill
            isActive={view === 'list'}
            onClick={() => onChangeView('list')}
            icon={<IconList className="size-4" />}
            label={t('views.list')}
          />
        </div>
      </div>
    </header>
  );
}

function ViewPill({
  isActive,
  onClick,
  icon,
  label,
}: {
  isActive: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={isActive}
      onClick={onClick}
      className={cn(
        'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
        isActive
          ? 'bg-white text-slate-900 shadow-sm'
          : 'text-slate-500 hover:text-slate-700',
      )}
    >
      {icon}
      {label}
    </button>
  );
}
