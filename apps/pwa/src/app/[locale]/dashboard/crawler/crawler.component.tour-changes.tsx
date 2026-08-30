'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { IconChevronDown, IconSearch } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAgencyTourChanges, useTourChangeTimeline } from './crawler.api';
import { JobDebugModal } from './crawler.component.job-debug-modal';
import { ChangeIdentity, RunDetail } from './crawler.component.run-timeline';
import {
  JobStatusPill,
  TourChangePill,
  TourPresencePill,
} from './crawler.component.status-pill';
import {
  TOUR_CHANGE_KINDS,
  TourChangeKind,
  TourChangeRow,
} from './crawler.types';

/** One crawl run and the changes it produced on this page of results. */
interface RunGroup {
  jobId: number;
  rows: TourChangeRow[];
}

/**
 * Which tours this agency's crawls actually touched (E1-13).
 *
 * The gap it closes sits between two things the monitor already had: a run's
 * counters say *twelve* tours changed, and a tour's current status says where
 * one stands today. Neither can name the tour a run retired, which is the
 * first thing an operator investigating a complaint needs.
 *
 * Grouped by run rather than listed flat because a crawl is the unit of cause:
 * "this run removed these four" is a diagnosis, while four removals scattered
 * across a date column is a list to reassemble by hand.
 */
export function TourChanges({ agencyId }: { agencyId?: number }) {
  const t = useTranslations('dashboard.crawler.monitor.changes');
  const tKind = useTranslations('dashboard.crawler.monitor.changeKinds');
  const [kind, setKind] = useState<TourChangeKind>();
  const [search, setSearch] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [page, setPage] = useState(0);
  const [debugJobId, setDebugJobId] = useState<number>();

  const { data, error, isLoading, refresh } = useAgencyTourChanges(agencyId, {
    page,
    search,
    kind,
  });

  const isFiltered = !!search.trim() || !!kind;
  const groups = groupByRun(data?.items ?? []);

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(searchDraft);
          setPage(0);
        }}
      >
        <label htmlFor="tour-change-search" className="sr-only">
          {t('searchLabel')}
        </label>
        <div className="flex min-w-0 grow items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:ring-1 focus-within:ring-primary sm:max-w-xs">
          <IconSearch aria-hidden className="size-4 shrink-0 text-slate-400" />
          <input
            id="tour-change-search"
            type="search"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder={t('searchPlaceholder')}
            className="min-h-11 min-w-0 grow bg-transparent text-sm text-slate-700 outline-none"
          />
        </div>

        <label htmlFor="tour-change-kind" className="sr-only">
          {t('kindLabel')}
        </label>
        <select
          id="tour-change-kind"
          value={kind ?? ''}
          onChange={(event) => {
            setKind((event.target.value || undefined) as TourChangeKind);
            setPage(0);
          }}
          className="min-h-11 rounded-xl border border-line bg-white px-3 text-[13px] font-medium text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <option value="">{t('kindAll')}</option>
          {TOUR_CHANGE_KINDS.map((value) => (
            <option key={value} value={value}>
              {tKind(value)}
            </option>
          ))}
        </select>

        <button
          type="submit"
          className="min-h-11 rounded-xl border border-line px-3 text-[13px] font-medium text-slate-700 transition-colors duration-200 ease-out hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t('searchAction')}
        </button>
        {isFiltered && (
          <button
            type="button"
            onClick={() => {
              setSearchDraft('');
              setSearch('');
              setKind(undefined);
              setPage(0);
            }}
            className="min-h-11 rounded-xl px-3 text-[13px] font-medium text-slate-500 transition-colors duration-200 ease-out hover:bg-canvas hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t('clearFilters')}
          </button>
        )}
      </form>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        className="flex flex-col gap-3"
        isEmpty={(loaded) => !loaded?.items.length}
        // Two different emptinesses: this agency has no recorded change at
        // all, or none matches what the operator asked for. Neither claims
        // anything about runs that predate the recording.
        emptyMessage={isFiltered ? t('emptyFiltered') : t('empty')}
        errorTitle={t('dataError.title')}
        errorMessage={t('dataError.message')}
        retryText={t('dataError.retry')}
        onRetry={refresh}
      >
        {groups.map((group) => (
          <RunGroupPanel
            key={group.jobId}
            group={group}
            agencyId={agencyId}
            onOpenDebug={() => setDebugJobId(group.jobId)}
          />
        ))}
      </DataView>

      {!!data?.items.length && (
        <ChangePager
          page={data.meta.page}
          pageCount={data.meta.pageCount}
          total={data.meta.total}
          onPage={setPage}
        />
      )}

      <JobDebugModal
        jobId={debugJobId}
        isOpen={debugJobId != null}
        onClose={() => setDebugJobId(undefined)}
      />
    </div>
  );
}

/** Consecutive rows share a run — the list is already ordered newest first. */
function groupByRun(rows: TourChangeRow[]): RunGroup[] {
  const groups: RunGroup[] = [];
  for (const row of rows) {
    const current = groups[groups.length - 1];
    if (current?.jobId === row.jobId) current.rows.push(row);
    else groups.push({ jobId: row.jobId, rows: [row] });
  }
  return groups;
}

/**
 * One run's changes, under a header that opens the run itself.
 *
 * The header is the cause and the rows are the effect, so the run's own
 * diagnosis is one interaction away rather than on another tab: an operator
 * who has just found the removal should not have to go looking for the crawl
 * that decided it.
 */
function RunGroupPanel({
  group,
  agencyId,
  onOpenDebug,
}: {
  group: RunGroup;
  agencyId?: number;
  onOpenDebug: () => void;
}) {
  const t = useTranslations('dashboard.crawler.monitor.changes');
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const newest = group.rows[0];

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 bg-slate-50/60 p-3 text-start transition-colors duration-200 ease-out hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary lg:px-4"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <JobStatusPill status={newest.jobStatus} />
          <span className="text-[12px] text-slate-500">
            {format.dateTime(new Date(newest.at), 'stamp')}
          </span>
          <span className="text-[12px] font-medium text-slate-600">
            {t('runGroup', { count: group.rows.length })}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-slate-500">
          {t('openRun')}
          <IconChevronDown
            aria-hidden
            className={cn(
              'size-4 shrink-0 transition-transform duration-200 ease-out',
              open && 'rotate-180',
            )}
          />
        </span>
      </button>

      {open && (
        <RunDetail
          jobId={group.jobId}
          onOpenDebug={onOpenDebug}
          showChanges={false}
        />
      )}

      <ul className="divide-y divide-line border-t border-line">
        {group.rows.map((row) => (
          <ChangeRow key={row.id} change={row} agencyId={agencyId} />
        ))}
      </ul>
    </section>
  );
}

/** One changed tour, expanding into everything every run ever did to it. */
function ChangeRow({
  change,
  agencyId,
}: {
  change: TourChangeRow;
  agencyId?: number;
}) {
  const t = useTranslations('dashboard.crawler.monitor.changes');
  const [open, setOpen] = useState(false);

  return (
    <li className="bg-white">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-start justify-between gap-3 p-3 text-start transition-colors duration-200 ease-out hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary lg:px-4"
      >
        <ChangeIdentity change={change} />
        <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-slate-500">
          <span className="sr-only">{t('openTimeline')}</span>
          <IconChevronDown
            aria-hidden
            className={cn(
              'size-4 transition-transform duration-200 ease-out',
              open && 'rotate-180',
            )}
          />
        </span>
      </button>

      {open && <TourTimeline agencyId={agencyId} tourId={change.tour.id} />}
    </li>
  );
}

/**
 * One tour's history, under where it stands today.
 *
 * The current facts sit above a rule and are labeled as current, because they
 * are read from the live row: a tour restored yesterday is `seen` now even
 * though the event below it says it was removed last week. Merging the two
 * would make the newest event look like the tour's state.
 */
function TourTimeline({
  agencyId,
  tourId,
}: {
  agencyId?: number;
  tourId: number;
}) {
  const t = useTranslations('dashboard.crawler.monitor.changes');
  const format = useFormatter();
  const { data, error, isLoading, refresh } = useTourChangeTimeline(
    agencyId,
    tourId,
  );

  return (
    <div className="border-t border-line bg-slate-50/60 p-3 lg:px-4">
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        variant="inline"
        className="flex flex-col gap-3"
        errorTitle={t('timelineError.title')}
        errorMessage={t('timelineError.message')}
        retryText={t('timelineError.retry')}
        onRetry={refresh}
      >
        {data && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line pb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                {t('currentTitle')}
              </span>
              <TourPresencePill status={data.tour.sourceStatus} />
              <span className="text-[12px] text-slate-500">
                {t('lastSeen', {
                  date: format.dateTime(
                    new Date(data.tour.sourceSeenAt),
                    'stamp',
                  ),
                })}
              </span>
            </div>

            {data.events.length ? (
              <ol className="flex flex-col gap-2">
                {data.events.map((event) => (
                  <TimelineEvent key={event.id} event={event} />
                ))}
              </ol>
            ) : (
              <p className="text-[13px] leading-relaxed text-slate-500">
                {t('timelineEmpty')}
              </p>
            )}

            {data.total > data.events.length && (
              <p className="text-[12px] text-slate-500">
                {t('shownOf', {
                  shown: data.events.length,
                  total: data.total,
                })}
              </p>
            )}
          </>
        )}
      </DataView>
    </div>
  );
}

/**
 * One historical event, and the run behind it.
 *
 * The run opens in place rather than linking away: the operator is three
 * disclosures into an investigation, and a navigation would cost the position
 * they built to get here.
 */
function TimelineEvent({ event }: { event: TourChangeRow }) {
  const t = useTranslations('dashboard.crawler.monitor.changes');
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);

  return (
    <li className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 p-2.5">
        <TourChangePill kind={event.kind} />
        <span className="text-[12px] text-slate-500">
          {format.dateTime(new Date(event.at), 'stamp')}
        </span>
        <JobStatusPill status={event.jobStatus} />
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          className="ms-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-primary-700 transition-colors duration-200 ease-out hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t('openRun')}
          <IconChevronDown
            aria-hidden
            className={cn(
              'size-4 transition-transform duration-200 ease-out',
              open && 'rotate-180',
            )}
          />
        </button>
      </div>

      {open && (
        <>
          <RunDetail
            jobId={event.jobId}
            onOpenDebug={() => setDebugOpen(true)}
            showChanges={false}
          />
          <JobDebugModal
            jobId={event.jobId}
            isOpen={debugOpen}
            onClose={() => setDebugOpen(false)}
          />
        </>
      )}
    </li>
  );
}

function ChangePager({
  page,
  pageCount,
  total,
  onPage,
}: {
  page: number;
  pageCount: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const t = useTranslations('dashboard.crawler.monitor.changes');

  const button =
    'min-h-11 rounded-xl border border-line px-3 text-[13px] font-medium text-slate-600 transition-colors duration-200 ease-out hover:bg-canvas disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[12px] text-slate-500">
        {t('total', { total })}
      </p>
      {pageCount > 1 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={button}
            disabled={page === 0}
            onClick={() => onPage(page - 1)}
          >
            {t('newer')}
          </button>
          <button
            type="button"
            className={button}
            disabled={page + 1 >= pageCount}
            onClick={() => onPage(page + 1)}
          >
            {t('older')}
          </button>
        </div>
      )}
    </div>
  );
}
