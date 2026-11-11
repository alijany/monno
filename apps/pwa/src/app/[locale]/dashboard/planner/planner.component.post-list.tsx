'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import {
  IconAlertTriangle,
  IconCalendarPlus,
  IconMessage2Share,
  IconPlus,
  IconSearchOff,
  IconX,
} from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { usePlannerText } from './planner.format';
import {
  dayKey,
  formatSlotDate,
  formatSlotDateTime,
  PlannerStatusFilter,
  plannerStatusFilters,
  postStatusMeta,
  ScheduledPost,
} from './planner.types';
import { useViewerTimeZone } from '@/i18n/i18n.hook.viewer-time-zone';

/**
 * The month as a list.
 *
 * It exists because a calendar cell can only hold three chips: the fourth post
 * of a busy day was previously counted ("+۲ پست دیگر") and then unreachable —
 * it could not be opened, moved or deleted anywhere in the product. This view
 * is the same month, the same board data and the same post modal; only the
 * shape differs, so nothing here is a second source of truth.
 */
export function PlannerPostList({
  posts,
  status,
  day,
  onChangeStatus,
  onClearDay,
  onShowAll,
  onOpenPost,
  onCompose,
}: {
  /** Every post of the selected month, unfiltered. */
  posts: ScheduledPost[];
  status: PlannerStatusFilter | null;
  /** `YYYY-MM-DD` viewer-zone day the list is scoped to, or null for the month. */
  day: string | null;
  onChangeStatus: (next: PlannerStatusFilter | null) => void;
  onClearDay: () => void;
  /**
   * Drops the day and the status together. One callback rather than two calls,
   * because both write the same URL and the second would overwrite the first.
   */
  onShowAll: () => void;
  onOpenPost: (post: ScheduledPost) => void;
  onCompose: () => void;
}) {
  const t = useTranslations('dashboard.planner');
  const locale = useLocale();
  const tz = useViewerTimeZone();

  const shown = useMemo(() => {
    return posts
      .filter((post) => !day || dayKey(post.scheduledAt, tz) === day)
      .filter((post) => !status || post.status === status)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }, [posts, day, status, tz]);

  const isFiltered = !!day || !!status;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <StatusPill
          isActive={!status}
          onClick={() => onChangeStatus(null)}
          label={t('list.filters.all')}
        />
        {plannerStatusFilters.map((option) => (
          <StatusPill
            key={option}
            isActive={status === option}
            onClick={() => onChangeStatus(option)}
            label={t(`statuses.${option}`)}
          />
        ))}

        {/* The day scope arrives from a calendar cell's overflow count, so it
            says which day it came from and how to get the month back. */}
        {day && (
          <button
            type="button"
            onClick={onClearDay}
            className="flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1.5 text-xs font-medium text-white"
          >
            {t('list.dayScope', { date: formatSlotDate(day, locale, tz) })}
            <IconX className="size-3.5" aria-hidden />
            <span className="sr-only">{t('list.clearDay')}</span>
          </button>
        )}

        <span className="ms-auto text-xs text-slate-400">
          {t('list.results', { count: shown.length })}
        </span>
      </div>

      {shown.length === 0 ? (
        // An empty month and an empty filter are different problems with
        // different ways out — the same split `my-tours` makes.
        isFiltered ? (
          <EmptyFilter onShowAll={onShowAll} />
        ) : (
          <EmptyMonth onCompose={onCompose} />
        )
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((post) => (
            <li key={post.id}>
              <PostRow post={post} onOpen={onOpenPost} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatusPill({
  isActive,
  onClick,
  label,
}: {
  isActive: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={isActive}
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
        isActive
          ? 'border-slate-800 bg-slate-800 text-white'
          : 'border-slate-200 text-slate-600 hover:border-slate-300',
      )}
    >
      {label}
    </button>
  );
}

/** One post, wide enough to be read rather than decoded. */
function PostRow({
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

  return (
    <button
      type="button"
      onClick={() => onOpen(post)}
      className="flex w-full items-start gap-3 px-4 py-3 text-start transition hover:bg-slate-50"
    >
      {/* Served from our storage — the same URL Instagram fetches. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={post.assetUrl}
        alt=""
        className="size-14 shrink-0 rounded-xl border border-slate-200 object-cover"
      />

      <div className="min-w-0 grow">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-700">
            {formatSlotDateTime(post.scheduledAt, locale, tz)}
          </span>
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
              meta.tone,
            )}
          >
            {statusLabel(post.status)}
          </span>
        </div>

        <p
          className={cn(
            'mt-1 line-clamp-2 text-sm leading-6',
            post.caption?.trim() ? 'text-slate-600' : 'text-slate-400',
          )}
        >
          {post.caption?.trim() || t('noCaption')}
        </p>

        {/* Why it broke, in the row — the list is where an agency goes looking
            for what needs attention, and "Failed" alone is not an answer. */}
        {post.status === 'failed' && post.failureReason && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-red-700">
            <IconAlertTriangle className="size-3.5 shrink-0" />
            {t(`failures.${post.failureReason}.title`)}
          </p>
        )}

        {post.autoReplyEnabled && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <IconMessage2Share className="size-3.5 shrink-0" />
            {post.autoReplySentCount > 0
              ? t('autoReply.liveSent', { count: post.autoReplySentCount })
              : t('autoReply.title')}
          </p>
        )}
      </div>
    </button>
  );
}

function EmptyMonth({ onCompose }: { onCompose: () => void }) {
  const t = useTranslations('dashboard.planner');

  return (
    <div className="p-8 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <IconCalendarPlus className="size-6" />
      </span>
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">
        {t('list.emptyMonth')}
      </p>
      <Button onClick={onCompose} className="mt-4 gap-1.5">
        <IconPlus className="size-4" />
        {t('newPost')}
      </Button>
    </div>
  );
}

function EmptyFilter({ onShowAll }: { onShowAll: () => void }) {
  const t = useTranslations('dashboard.planner');

  return (
    <div className="p-8 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <IconSearchOff className="size-6" />
      </span>
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">
        {t('list.noMatches')}
      </p>
      <Button
        variant="outline"
        onClick={onShowAll}
        className="mt-4 border-slate-200 text-slate-600"
      >
        {t('list.showAll')}
      </Button>
    </div>
  );
}
