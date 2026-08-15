'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import {
  IconChevronLeft,
  IconChevronRight,
  IconMessage2Share,
  IconPlus,
} from '@tabler/icons-react';
import {
  calendarFns,
  formatMonthHeading,
  weekdayLabels,
} from '@/i18n/i18n.util.calendar';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { usePlannerText } from './planner.format';
import {
  dayKey,
  formatTehranTime,
  monthGrid,
  postStatusMeta,
  ScheduledPost,
  formatTehranDate,
  PLANNER_TZ,
  shiftMonth,
  tehran,
  tehranNow,
} from './planner.types';

/** Beyond this a cell would grow taller than its neighbours and break the grid. */
const CHIPS_PER_DAY = 3;

/**
 * The month view — the planner's main surface.
 *
 * Always Tehran-anchored, and drawn in the reader's own calendar: a Jalali
 * month under `fa`, because the agencies using this think in Jalali months and
 * "۱۹ مرداد" is where they expect to find the post they planned — and a
 * Gregorian month under any other locale, where a Jalali grid would be
 * unreadable. It doubles as the date picker: composing starts by clicking the
 * day you want, which is how a calendar is supposed to be used.
 */
export function PlannerCalendar({
  posts,
  viewMonth,
  onChangeMonth,
  onPickDay,
  onOpenPost,
  canCompose,
}: {
  posts: ScheduledPost[];
  viewMonth: Date;
  onChangeMonth: (next: Date) => void;
  onPickDay: (day: Date) => void;
  onOpenPost: (post: ScheduledPost) => void;
  canCompose: boolean;
}) {
  const t = useTranslations('dashboard.planner');
  // The month arrows say the same thing as every other calendar in the app, so
  // they read from the shared namespace rather than a planner-only copy.
  const tCalendar = useTranslations('calendar');
  const locale = useLocale();
  const { startOfDay, isSameDay, isSameMonth } = calendarFns(locale);
  const days = useMemo(() => monthGrid(viewMonth, locale), [viewMonth, locale]);

  /** Posts bucketed by Tehran day, each bucket ordered by the hour it goes out. */
  const byDay = useMemo(() => {
    const buckets = new Map<string, ScheduledPost[]>();

    for (const post of posts) {
      const key = dayKey(post.scheduledAt);
      const bucket = buckets.get(key);
      if (bucket) bucket.push(post);
      else buckets.set(key, [post]);
    }

    for (const bucket of buckets.values()) {
      bucket.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    }

    return buckets;
  }, [posts]);

  const today = startOfDay(tehranNow());

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={tCalendar('prevMonth')}
            onClick={() => onChangeMonth(shiftMonth(viewMonth, -1, locale))}
          >
            {/* "Previous" points toward the start of the line, which flips with
                the writing direction. */}
            <IconChevronRight className="size-5 ltr:hidden" />
            <IconChevronLeft className="size-5 rtl:hidden" />
          </Button>
          <h2 className="min-w-32 text-center font-bold text-slate-900">
            {formatMonthHeading(locale, tehran(viewMonth))}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            aria-label={tCalendar('nextMonth')}
            onClick={() => onChangeMonth(shiftMonth(viewMonth, 1, locale))}
          >
            <IconChevronLeft className="size-5 ltr:hidden" />
            <IconChevronRight className="size-5 rtl:hidden" />
          </Button>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="border-slate-200 text-slate-600 hover:bg-slate-50"
          onClick={() => onChangeMonth(tehranNow())}
        >
          {t('calendar.thisMonth')}
        </Button>
      </header>

      <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/60 text-center text-xs font-semibold text-slate-500">
        {weekdayLabels(locale).map((label, column) => (
          <div key={column} className="py-2">
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const key = dayKey(day);
          const dayPosts = byDay.get(key) ?? [];
          const inMonth = isSameMonth(day, tehran(viewMonth));
          const isToday = isSameDay(day, today);
          const isPast = startOfDay(day) < today;

          return (
            <DayCell
              key={key}
              day={day}
              posts={dayPosts}
              inMonth={inMonth}
              isToday={isToday}
              isPast={isPast}
              canCompose={canCompose && !isPast}
              onPickDay={onPickDay}
              onOpenPost={onOpenPost}
            />
          );
        })}
      </div>
    </section>
  );
}

function DayCell({
  day,
  posts,
  inMonth,
  isToday,
  isPast,
  canCompose,
  onPickDay,
  onOpenPost,
}: {
  day: Date;
  posts: ScheduledPost[];
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  canCompose: boolean;
  onPickDay: (day: Date) => void;
  onOpenPost: (post: ScheduledPost) => void;
}) {
  const t = useTranslations('dashboard.planner');
  const locale = useLocale();
  const dayNumber = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    timeZone: PLANNER_TZ,
  }).format(day);
  const visible = posts.slice(0, CHIPS_PER_DAY);
  const hidden = posts.length - visible.length;

  return (
    <div
      className={cn(
        'group relative min-h-24 border-b border-l border-slate-100 p-1.5 last:border-l-0 lg:min-h-32 lg:p-2',
        !inMonth && 'bg-slate-50/50',
        isPast && inMonth && 'bg-slate-50/30',
      )}
    >
      <div className="flex items-center justify-between">
        <span
          className={cn(
            'flex size-6 items-center justify-center rounded-full text-xs',
            isToday
              ? 'bg-primary font-bold text-primary-ink'
              : inMonth
                ? 'text-slate-600'
                : 'text-slate-300',
          )}
        >
          {dayNumber}
        </span>

        {/*
          Compose lives on the day, not in a modal date field: the calendar is
          the date picker. Hidden on past days — a slot that has already gone by
          cannot be scheduled, and offering it would only produce an error.

          Always visible on touch, hover-revealed on desktop: there is no hover
          on a phone, so an `opacity-0 group-hover` affordance would simply not
          exist for half the users.
        */}
        {canCompose && (
          <button
            type="button"
            onClick={() => onPickDay(day)}
            aria-label={t('calendar.addPostOn', {
              date: formatTehranDate(day, locale),
            })}
            className="flex size-6 items-center justify-center rounded-full text-slate-300 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
          >
            <IconPlus className="size-4" />
          </button>
        )}
      </div>

      <div className="mt-1 space-y-1">
        {visible.map((post) => (
          <PostChip key={post.id} post={post} onOpen={onOpenPost} />
        ))}

        {hidden > 0 && (
          <p className="px-1 text-[10px] text-slate-400">
            {t('calendar.morePosts', { count: hidden })}
          </p>
        )}
      </div>
    </div>
  );
}

function PostChip({
  post,
  onOpen,
}: {
  post: ScheduledPost;
  onOpen: (post: ScheduledPost) => void;
}) {
  const t = useTranslations('dashboard.planner');
  const { statusLabel } = usePlannerText();
  const locale = useLocale();
  const meta = postStatusMeta[post.status];

  return (
    <button
      type="button"
      onClick={() => onOpen(post)}
      title={post.caption || statusLabel(post.status)}
      className={cn(
        'flex w-full items-center gap-1 rounded-lg px-1.5 py-1 text-start text-[10px] leading-4 transition hover:brightness-95 lg:text-[11px]',
        meta.chip,
      )}
    >
      <span className="shrink-0 font-medium tabular-nums" dir="ltr">
        {formatTehranTime(post.scheduledAt, locale)}
      </span>
      <span className="truncate opacity-90">
        {post.caption?.trim() || t('noCaption')}
      </span>

      {/*
        An armed post answers strangers on its own, so the calendar says which
        ones do — otherwise the only way to know is to open every post.
      */}
      {post.autoReplyEnabled && (
        <IconMessage2Share
          className="size-3 shrink-0 opacity-70"
          aria-label={t('autoReply.title')}
        />
      )}
    </button>
  );
}
