'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { IconMessage2Share, IconPlus } from '@tabler/icons-react';
import { calendarFns, weekdayLabels } from '@/i18n/i18n.util.calendar';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { usePlannerText } from './planner.format';
import {
  dayKey,
  formatSlotTime,
  monthGrid,
  postStatusMeta,
  ScheduledPost,
  ScheduledPostStatus,
  formatSlotDate,
  zoned,
  zonedNow,
} from './planner.types';
import { useViewerTimeZone } from '@/i18n/i18n.hook.viewer-time-zone';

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
  onPickDay,
  onOpenPost,
  onShowDay,
  canCompose,
}: {
  posts: ScheduledPost[];
  viewMonth: Date;
  onPickDay: (day: Date) => void;
  onOpenPost: (post: ScheduledPost) => void;
  /** Hand a day over to the list, which is the only view without a cap. */
  onShowDay: (day: Date) => void;
  canCompose: boolean;
}) {
  const locale = useLocale();
  const tz = useViewerTimeZone();
  const { startOfDay, isSameDay, isSameMonth } = calendarFns(locale);
  const days = useMemo(() => monthGrid(viewMonth, locale, tz), [viewMonth, locale, tz]);

  /** Posts bucketed by viewer-zone day, each bucket ordered by the hour it goes out. */
  const byDay = useMemo(() => {
    const buckets = new Map<string, ScheduledPost[]>();

    for (const post of posts) {
      const key = dayKey(post.scheduledAt, tz);
      const bucket = buckets.get(key);
      if (bucket) bucket.push(post);
      else buckets.set(key, [post]);
    }

    for (const bucket of buckets.values()) {
      bucket.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    }

    return buckets;
  }, [posts, tz]);

  const today = startOfDay(zonedNow(tz));

  return (
    <div>
      <StatusLegend posts={posts} />

      <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/60 text-center text-xs font-semibold text-slate-500">
        {weekdayLabels(locale).map((label, column) => (
          <div key={column} className="py-2">
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const key = dayKey(day, tz);
          const dayPosts = byDay.get(key) ?? [];
          const inMonth = isSameMonth(day, zoned(viewMonth, tz));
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
              onShowDay={onShowDay}
            />
          );
        })}
      </div>
    </div>
  );
}

/**
 * What the chip colours mean, in words.
 *
 * A chip is small enough that its status only shows as a tint, which says
 * nothing on its own and nothing at all to a reader who cannot separate the
 * tints. The legend is drawn from the statuses actually on the board — a key
 * for six states when the month only contains two is noise, and on a phone it
 * would push the calendar off the screen.
 */
function StatusLegend({ posts }: { posts: ScheduledPost[] }) {
  const t = useTranslations('dashboard.planner');
  const { statusLabel } = usePlannerText();

  const shown = useMemo(() => {
    const present = new Set(posts.map((post) => post.status));
    return (Object.keys(postStatusMeta) as ScheduledPostStatus[]).filter(
      (status) => present.has(status),
    );
  }, [posts]);

  if (shown.length === 0) return null;

  return (
    <ul
      aria-label={t('calendar.legend')}
      className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-4 py-2"
    >
      {shown.map((status) => (
        <li
          key={status}
          // The same paint a chip wears, so the mapping needs no explaining.
          className={cn(
            'rounded-lg px-2 py-0.5 text-[10px] leading-4 lg:text-[11px]',
            postStatusMeta[status].chip,
          )}
        >
          {statusLabel(status)}
        </li>
      ))}
    </ul>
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
  onShowDay,
}: {
  day: Date;
  posts: ScheduledPost[];
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  canCompose: boolean;
  onPickDay: (day: Date) => void;
  onOpenPost: (post: ScheduledPost) => void;
  onShowDay: (day: Date) => void;
}) {
  const t = useTranslations('dashboard.planner');
  const locale = useLocale();
  const tz = useViewerTimeZone();
  const dayNumber = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    timeZone: tz,
  }).format(day);
  const visible = posts.slice(0, CHIPS_PER_DAY);
  const hidden = posts.length - visible.length;

  return (
    <div
      className={cn(
        'group relative min-h-20 border-b border-l border-slate-100 p-1.5 last:border-l-0 lg:min-h-24 lg:p-2',
        !inMonth && 'bg-slate-50/50',
        isPast && inMonth && 'bg-slate-50/30',
      )}
    >
      {/*
        The whole day is the compose target — the calendar *is* the date picker,
        and the page says so ("click a day"), which a 24px hover-revealed plus
        could not honour on a phone or from a keyboard.

        It sits underneath the cell's content rather than wrapping it: a button
        cannot legally contain the chip buttons, and as a sibling it also cannot
        be reached by a chip's click. The content above it is
        `pointer-events-none`, so every pixel that is not a chip belongs to
        compose. Past days get no target at all — a slot that has gone by cannot
        be scheduled, and offering it would only produce an error.
      */}
      {canCompose && (
        <button
          type="button"
          onClick={() => onPickDay(day)}
          aria-label={t('calendar.addPostOn', {
            date: formatSlotDate(day, locale, tz),
          })}
          className="absolute inset-0 transition hover:bg-slate-50 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
        />
      )}

      <div className="pointer-events-none relative flex items-center justify-between">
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

        {/* Affordance only — the target is the cell behind it, which already
            carries the label. Revealed on hover or when the cell takes focus,
            so a keyboard user sees the same hint a mouse user does. */}
        {canCompose && (
          <IconPlus
            aria-hidden
            className="size-4 text-slate-300 lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100"
          />
        )}
      </div>

      <div className="pointer-events-none relative mt-1 space-y-1">
        {visible.map((post) => (
          <PostChip key={post.id} post={post} onOpen={onOpenPost} />
        ))}

        {/*
          A count used to be the end of the road: the fourth post of a day was
          named and then unreachable. It now hands the day to the list, which
          has no cap.
        */}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => onShowDay(day)}
            className="pointer-events-auto w-full rounded px-1 text-start text-[10px] text-slate-500 underline underline-offset-2 transition hover:text-slate-700"
          >
            {t('calendar.morePosts', { count: hidden })}
          </button>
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
  const tz = useViewerTimeZone();
  const meta = postStatusMeta[post.status];

  /**
   * The whole chip in one sentence, because the visible half is width-dependent
   * — the caption is the first thing to go in a 50px phone cell, and status is
   * never written out at all. Set as the name of the button rather than
   * assembled from its contents, so what a screen reader hears does not change
   * with the viewport.
   */
  const label = t('calendar.postLabel', {
    time: formatSlotTime(post.scheduledAt, locale, tz),
    status: statusLabel(post.status),
    caption: post.caption?.trim() || t('noCaption'),
    autoReply: post.autoReplyEnabled ? 'on' : 'off',
  });

  return (
    <button
      type="button"
      onClick={() => onOpen(post)}
      title={label}
      aria-label={label}
      className={cn(
        // `pointer-events-auto` re-arms the chip inside the day's
        // pointer-transparent content layer; `flex-wrap` is what keeps a narrow
        // cell honest — the thumbnail and markers hold the first line and the
        // time drops below them instead of overflowing the cell. A desktop cell
        // is wide enough for one line, so wrapping is turned off there and the
        // caption truncates into whatever width is left instead.
        'pointer-events-auto flex w-full flex-wrap items-center gap-x-1 gap-y-0.5 rounded-lg px-1 py-1 text-start text-[10px] leading-4 transition hover:brightness-95 lg:flex-nowrap lg:px-1.5 lg:text-[11px]',
        meta.chip,
      )}
    >
      <span aria-hidden className="flex shrink-0 items-center gap-1">
        {/* Which post this is, before any word is read — and the one thing
            that still fits when the cell is 50px wide.
            Served from our storage, like the modal's. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={post.assetUrl}
          alt=""
          className="size-4 shrink-0 rounded object-cover ring-1 ring-black/5"
        />

        {/*
          An armed post answers strangers on its own, so the calendar says which
          ones do — otherwise the only way to know is to open every post. Fixed
          size, so it is never the thing that overflows the pill.
        */}
        {post.autoReplyEnabled && (
          <IconMessage2Share className="size-3 shrink-0 opacity-70" />
        )}
      </span>

      <span
        aria-hidden
        className="shrink-0 font-medium tabular-nums"
        dir="ltr"
      >
        {formatSlotTime(post.scheduledAt, locale, tz)}
      </span>

      {/* Whatever width is left after the fixed parts; gone entirely on a
          phone, where there is none. */}
      <span aria-hidden className="hidden min-w-0 truncate opacity-90 lg:block">
        {post.caption?.trim() || t('noCaption')}
      </span>
    </button>
  );
}
