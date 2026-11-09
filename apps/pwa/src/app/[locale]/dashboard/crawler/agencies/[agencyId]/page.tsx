'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconArrowLeft,
  IconArrowRight,
  IconRefresh,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useAgencyCrawlDetail } from '../../crawler.api';
import {
  CoverageFacts,
  CrawlCoveragePill,
  CrawlHealthPill,
  CrawlSchedulePill,
} from '../../crawler.component.status-pill';
import { RunTimeline } from '../../crawler.component.run-timeline';
import { TourChanges } from '../../crawler.component.tour-changes';
import { VolumeChange, VolumeTrend } from '../../crawler.component.volume';
import {
  AGENCY_MONITOR_TABS,
  AgencyCrawlDetailResponse,
  AgencyMonitorTab,
} from '../../crawler.types';

/**
 * One agency's crawl history (E1-13).
 *
 * The header answers the operator's first question — is this crawl working,
 * where does it read from, and when does it run again — before any run row is
 * read. Trend and timeline then share one result panel, so loading, empty,
 * error and results never move the reader to a different layout.
 *
 * Runs and tour changes are two tabs of one investigation, not two screens:
 * the runs answer "did the crawl work", the changes answer "what did it do to
 * the inventory", and the header verdict above stays true for both.
 */
export default function AgencyCrawlMonitorPage() {
  // `useSearchParams` needs a Suspense boundary in the App Router (same pattern
  // as dashboard/crawler/page.tsx and dashboard/planner/page.tsx).
  return (
    <Suspense fallback={null}>
      <AgencyCrawlMonitorScreen />
    </Suspense>
  );
}

function AgencyCrawlMonitorScreen() {
  const t = useTranslations('dashboard.crawler.monitor.detail');
  const params = useParams<{ agencyId: string }>();
  const search = useSearchParams();
  const agencyId = Number(params.agencyId);
  const [page, setPage] = useState(0);
  const [tab, setTab] = useState<AgencyMonitorTab>('runs');

  const { data, error, isLoading, refresh } = useAgencyCrawlDetail(
    Number.isFinite(agencyId) ? agencyId : undefined,
    page,
  );

  // The list's own filter and page, carried here on the link and handed back
  // unchanged — returning to a reset list is how an operator loses the queue
  // they were working through.
  const backHref = `/dashboard/crawler${search.size ? `?${search.toString()}` : '?tab=monitoring'}`;

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.crawler.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-hidden">
          <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 grow">
                <Link
                  href={backHref}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-[13px] font-medium text-slate-500 outline-none transition-colors duration-200 ease-out hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <IconArrowRight aria-hidden className="size-4 ltr:hidden" />
                  <IconArrowLeft aria-hidden className="size-4 rtl:hidden" />
                  {t('back')}
                </Link>
                <h1 className="mt-1 truncate text-xl font-bold text-slate-900 lg:text-2xl">
                  {data?.agencyName ?? t('title')}
                </h1>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={refresh}
                className="min-h-11 gap-1.5"
              >
                <IconRefresh className="size-4" />
                {t('refresh')}
              </Button>
            </div>

            {data && <HeaderFacts detail={data} />}
          </header>

          <div className="flex grow flex-col gap-5 overflow-auto rounded-2xl border border-line bg-white p-4 lg:p-5">
            <DataView
              data={data}
              error={error}
              isLoading={isLoading}
              variant="inline"
              className="flex flex-col gap-5"
              errorTitle={t('dataError.title')}
              errorMessage={t('dataError.message')}
              retryText={t('dataError.retry')}
              onRetry={refresh}
            >
              {data && (
                <>
                  <section>
                    <h2 className="text-[15px] font-bold text-slate-900">
                      {t('trendTitle')}
                    </h2>
                    <p className="mb-3 mt-1 text-sm leading-6 text-slate-600">
                      {t('trendIntro')}
                    </p>
                    <VolumeTrend points={data.trend} />
                  </section>

                  <div
                    role="tablist"
                    aria-label={t('tabs.label')}
                    className="flex flex-wrap items-center gap-1 border-b border-line"
                  >
                    {AGENCY_MONITOR_TABS.map((id) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={tab === id}
                        onClick={() => setTab(id)}
                        className={cn(
                          'min-h-11 whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          tab === id
                            ? 'border-primary text-primary-700'
                            : 'border-transparent text-slate-500 hover:text-slate-800',
                        )}
                      >
                        {t(`tabs.${id}`)}
                      </button>
                    ))}
                  </div>

                  {tab === 'runs' && (
                    <section className="flex flex-col gap-3">
                      <RunTimeline
                        runs={data.runs}
                        isLoading={false}
                        onRetry={refresh}
                      />
                      <RunPager
                        page={data.runsMeta.page}
                        pageCount={data.runsMeta.pageCount}
                        onPage={setPage}
                      />
                    </section>
                  )}

                  {tab === 'changes' && <TourChanges agencyId={agencyId} />}
                </>
              )}
            </DataView>
          </div>
        </div>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

/** Health, source, schedule and next run — the four facts before the history. */
function HeaderFacts({ detail }: { detail: AgencyCrawlDetailResponse }) {
  const t = useTranslations('dashboard.crawler.monitor.detail');
  const tRow = useTranslations('dashboard.crawler.monitor.row');
  const format = useFormatter();

  const stamp = (value?: string) =>
    value ? format.dateTime(new Date(value), 'stamp') : tRow('never');

  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <CrawlHealthPill health={detail.health} />
        <CrawlCoveragePill state={detail.coverage.state} />
        <CrawlSchedulePill state={detail.schedule.state} />
        <a
          href={detail.source.address}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="min-w-0 truncate text-[12px] text-primary-700 hover:underline"
        >
          {detail.source.host}
        </a>
      </div>

      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
        <span>{tRow('lastAttempt', { date: stamp(detail.lastAttemptAt) })}</span>
        <span aria-hidden>·</span>
        <span>{tRow('lastSuccess', { date: stamp(detail.lastSuccessAt) })}</span>
        <CoverageFacts coverage={detail.coverage} />
        <span aria-hidden>·</span>
        <span>
          {detail.schedule.nextRunAt
            ? tRow('nextRun', { date: stamp(detail.schedule.nextRunAt) })
            : t('noNextRun')}
        </span>
      </p>

      <VolumeChange volume={detail.volume} />
    </div>
  );
}

function RunPager({
  page,
  pageCount,
  onPage,
}: {
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
}) {
  const t = useTranslations('dashboard.crawler.monitor.pager');
  const format = useFormatter();
  if (pageCount <= 1) return null;

  const button =
    'min-h-11 rounded-xl border border-line px-3 text-[13px] font-medium text-slate-600 transition-colors duration-200 ease-out hover:bg-canvas disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[12px] text-slate-500">
        {t('runPosition', {
          page: format.number(page + 1, 'integer'),
          pageCount: format.number(pageCount, 'integer'),
        })}
      </p>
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
    </div>
  );
}
