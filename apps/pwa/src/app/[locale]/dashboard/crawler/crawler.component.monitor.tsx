'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { IconChevronLeft, IconChevronRight, IconSearch } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAgencyCrawlSummary } from './crawler.api';
import {
  CrawlHealthPill,
  CrawlSchedulePill,
  CoverageFacts,
  CrawlCoveragePill,
} from './crawler.component.status-pill';
import { VolumeChange } from './crawler.component.volume';
import {
  AgencyCrawlHealthCounts,
  AgencyCrawlHealthFilter,
  AgencyCrawlSummaryRow,
  CRAWL_HEALTH_FILTERS,
} from './crawler.types';

export interface MonitorFilters {
  search: string;
  health?: AgencyCrawlHealthFilter;
  page: number;
}

export const EMPTY_MONITOR_FILTERS: MonitorFilters = { search: '', page: 0 };

/** Serialised onto the agency link so the detail's back link can restore it. */
export function monitorFiltersToParams(filters: MonitorFilters): string {
  const params = new URLSearchParams({ tab: 'monitoring' });
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.health) params.set('health', filters.health);
  if (filters.page) params.set('page', String(filters.page));
  return params.toString();
}

/**
 * The crawler dashboard's monitoring tab: which agency needs attention, right
 * now, ranked so the operator does not have to read every row to find out.
 *
 * Replaces the flat latest-ten-jobs feed. That list could not say which agency
 * owned a target, whether a completed run covered the whole site, or whether
 * volume was trending — three questions an operator asks before any single run
 * matters.
 */
export function CrawlMonitor({
  filters,
  onFiltersChange,
}: {
  filters: MonitorFilters;
  onFiltersChange: (filters: MonitorFilters) => void;
}) {
  const t = useTranslations('dashboard.crawler.monitor');
  // Seeded once from the committed filter — which the page restored from the
  // query string — and thereafter owned by the field until it is submitted.
  const [searchDraft, setSearchDraft] = useState(filters.search);
  const { data, error, isLoading, refresh } = useAgencyCrawlSummary({
    page: filters.page,
    search: filters.search,
    health: filters.health,
  });

  const isFiltered = !!filters.search.trim() || !!filters.health;

  return (
    <div className="flex flex-col gap-4">
      <HealthCounts
        counts={data?.counts}
        active={filters.health}
        onSelect={(health) =>
          onFiltersChange({ ...filters, health, page: 0 })
        }
      />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onFiltersChange({ ...filters, search: searchDraft, page: 0 });
        }}
      >
        <label htmlFor="monitor-search" className="sr-only">
          {t('searchLabel')}
        </label>
        <div className="flex min-w-0 grow items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:ring-1 focus-within:ring-primary sm:max-w-xs">
          <IconSearch aria-hidden className="size-4 shrink-0 text-slate-400" />
          <input
            id="monitor-search"
            type="search"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder={t('searchPlaceholder')}
            className="min-h-11 min-w-0 grow bg-transparent text-sm text-slate-700 outline-none"
          />
        </div>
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
              onFiltersChange(EMPTY_MONITOR_FILTERS);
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
        className="divide-y divide-line overflow-hidden rounded-2xl border border-line"
        isEmpty={(loaded) => !loaded?.items.length}
        // Two different emptinesses, two different actions: nothing is
        // configured yet, or nothing matches what the operator asked for.
        emptyMessage={isFiltered ? t('empty.filtered') : t('empty.none')}
        errorTitle={t('dataError.title')}
        errorMessage={t('dataError.message')}
        retryText={t('dataError.retry')}
        onRetry={refresh}
      >
        {data?.items.map((row) => (
          <AgencyRow key={row.agencyId} row={row} filters={filters} />
        ))}
      </DataView>

      {!!data?.items.length && (
        <Pager
          page={data.meta.page}
          pageCount={data.meta.pageCount}
          total={data.meta.total}
          onPage={(page) => onFiltersChange({ ...filters, page })}
        />
      )}
    </div>
  );
}

/**
 * The four headline numbers, each a filter.
 *
 * They report the whole configured population even while the list below is
 * filtered — that is what lets an operator use "needs attention: 3" as a
 * destination rather than as a description of what they can already see.
 */
function HealthCounts({
  counts,
  active,
  onSelect,
}: {
  counts?: AgencyCrawlHealthCounts;
  active?: AgencyCrawlHealthFilter;
  onSelect: (health?: AgencyCrawlHealthFilter) => void;
}) {
  const t = useTranslations('dashboard.crawler.monitor.counts');
  const format = useFormatter();

  const values: Record<AgencyCrawlHealthFilter, number> = {
    attention: counts?.needsAttention ?? 0,
    running: counts?.running ?? 0,
    healthy: counts?.healthy ?? 0,
    never_run: counts?.neverRun ?? 0,
  };

  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {CRAWL_HEALTH_FILTERS.map((key) => {
        const isActive = active === key;
        return (
          <li key={key}>
            <button
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect(isActive ? undefined : key)}
              className={cn(
                'flex min-h-11 w-full flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-start transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                isActive
                  ? 'border-primary-200 bg-primary-50'
                  : 'border-line bg-white hover:bg-canvas',
              )}
            >
              <span className="text-[12px] text-slate-500">{t(key)}</span>
              <span
                className={cn(
                  'text-base font-bold',
                  key === 'attention' && values.attention > 0
                    ? 'text-amber-700'
                    : 'text-slate-900',
                )}
              >
                {counts ? format.number(values[key], 'integer') : '—'}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * One agency, in the order an operator reads it: who, where from, how it is,
 * then when and how much.
 *
 * The whole row is the link. Its facts are text rather than icons or color
 * alone, because at 390px the chips wrap and the reader still has to be able
 * to tell a paused-but-clean crawl from one that stopped working.
 */
function AgencyRow({
  row,
  filters,
}: {
  row: AgencyCrawlSummaryRow;
  filters: MonitorFilters;
}) {
  const t = useTranslations('dashboard.crawler.monitor.row');
  const format = useFormatter();

  const stamp = (value?: string) =>
    value ? format.dateTime(new Date(value), 'stamp') : t('never');

  return (
    <Link
      href={`/dashboard/crawler/agencies/${row.agencyId}?${monitorFiltersToParams(filters)}`}
      className="flex min-h-11 flex-wrap items-start justify-between gap-3 bg-white p-4 transition-colors sm:flex-nowrap duration-200 ease-out hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary lg:p-5"
    >
      <span className="flex min-w-0 grow flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-slate-900">
            {row.agencyName}
          </span>
          <CrawlHealthPill health={row.health} />
          <CrawlCoveragePill state={row.coverage.state} />
          <CrawlSchedulePill state={row.schedule.state} />
        </span>
        <span
          dir="ltr"
          className="truncate text-[12px] text-slate-400 rtl:text-end"
        >
          {row.source.host}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
          <span>{t('lastAttempt', { date: stamp(row.lastAttemptAt) })}</span>
          <span aria-hidden>·</span>
          <span>{t('lastSuccess', { date: stamp(row.lastSuccessAt) })}</span>
          <CoverageFacts coverage={row.coverage} />
          {row.schedule.nextRunAt && (
            <>
              <span aria-hidden>·</span>
              <span>{t('nextRun', { date: stamp(row.schedule.nextRunAt) })}</span>
            </>
          )}
        </span>
      </span>

      {/* A fixed end position: the two volume facts must not move between
          locales or as an agency name grows. */}
      <span className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
        <span className="text-[12px] text-slate-500">
          {row.latestFound == null
            ? t('noRuns')
            : t('found', {
                found: format.number(row.latestFound, 'integer'),
              })}
        </span>
        <VolumeChange volume={row.volume} />
      </span>
    </Link>
  );
}

/** Page controls; arrows carry an explicit direction under RTL. */
function Pager({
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
  const t = useTranslations('dashboard.crawler.monitor.pager');
  const format = useFormatter();
  if (pageCount <= 1) {
    return (
      <p className="text-[12px] text-slate-500">
        {t('total', { total: format.number(total, 'integer') })}
      </p>
    );
  }

  const button =
    'flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-slate-600 transition-colors duration-200 ease-out hover:bg-canvas disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[12px] text-slate-500">
        {t('position', {
          page: format.number(page + 1, 'integer'),
          pageCount: format.number(pageCount, 'integer'),
          total: format.number(total, 'integer'),
        })}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={button}
          disabled={page === 0}
          aria-label={t('previous')}
          onClick={() => onPage(page - 1)}
        >
          <IconChevronRight aria-hidden className="size-4 ltr:hidden" />
          <IconChevronLeft aria-hidden className="size-4 rtl:hidden" />
        </button>
        <button
          type="button"
          className={button}
          disabled={page + 1 >= pageCount}
          aria-label={t('next')}
          onClick={() => onPage(page + 1)}
        >
          <IconChevronLeft aria-hidden className="size-4 ltr:hidden" />
          <IconChevronRight aria-hidden className="size-4 rtl:hidden" />
        </button>
      </div>
    </div>
  );
}
