'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconPlus, IconRefresh } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCrawlTargets } from './crawler.api';
import { AddTargetModal } from './crawler.component.add-target-modal';
import { JobList } from './crawler.component.job-list';
import { TargetRow } from './crawler.component.target-row';
import { CRAWLER_TABS, CrawlerTab } from './crawler.types';

/**
 * Operating surface for configured crawls (E1-9).
 *
 * It is no longer an onboarding route. Real agencies are configured where their
 * address was approved (`/dashboard/agencies`), because that is where the
 * consent, the acceptance decision, and the URL already live; this screen is
 * where the resulting crawls are run, scheduled, debugged, and watched.
 *
 * Websites and recent runs are the two operator tasks on this page. Browser
 * availability and host resource gauges are deployment concerns, not crawl
 * controls, so they are deliberately absent from this surface.
 */
export default function CrawlerPage() {
  const t = useTranslations('dashboard.crawler');
  const { data, error, isLoading, refresh } = useCrawlTargets();
  const [addOpen, setAddOpen] = useState(false);
  const [tab, setTab] = useState<CrawlerTab>('websites');

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.crawler.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-hidden">
          <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-white p-4 lg:p-5">
            <div className="min-w-0 grow">
              <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                {t('title')}
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                {t('intro')}
              </p>
            </div>
            {/* Wraps rather than holds its width: at 390px the controls
                do not fit one line, and a `shrink-0` group pushed the primary
                action past the viewport edge where nothing could reach it. */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={refresh}
                className="min-h-11 gap-1.5"
              >
                <IconRefresh className="size-4" />
                {t('refresh')}
              </Button>
              <Button
                size="sm"
                onClick={() => setAddOpen(true)}
                className="min-h-11 gap-1.5"
              >
                <IconPlus className="size-4" />
                {t('addTestAction')}
              </Button>
            </div>
          </header>

          <div className="flex grow flex-col gap-4 overflow-auto rounded-2xl border border-line bg-white p-4 lg:p-5">
            <div
              role="tablist"
              aria-label={t('tabs.label')}
              className="flex flex-wrap items-center gap-1 border-b border-line"
            >
              {CRAWLER_TABS.map((id) => (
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

            {/* One result position for both tabs: loading, empty, error,
                and results never move the reader to a different layout. */}
            {tab === 'websites' && (
              <>
              <DataView
                data={data}
                error={error}
                isLoading={isLoading}
                className="divide-y divide-line overflow-hidden rounded-2xl border border-line"
                isEmpty={(loaded) => !loaded?.items.length}
                emptyMessage={t('empty.websites')}
                errorTitle={t('dataError.title')}
                errorMessage={t('dataError.message')}
                retryText={t('dataError.retry')}
                onRetry={refresh}
              >
                {data?.items?.map((target) => (
                  <TargetRow
                    key={target.id}
                    target={target}
                    onRefresh={refresh}
                  />
                ))}
              </DataView>

              {/* An empty state that names the action it cannot itself offer:
                  a real agency is configured from its website review, and an
                  operator standing here with nothing would otherwise reach for
                  the only button in sight — the test one. */}
              {!isLoading && !error && !data?.items.length && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-6 text-slate-500">
                  <span>{t('empty.realAgencyHint')}</span>
                  <Link
                    href="/dashboard/agencies"
                    className="font-medium text-primary-700 hover:underline"
                  >
                    {t('empty.openAgencies')}
                  </Link>
                </div>
              )}
              </>
            )}

            {tab === 'runs' && <JobList />}
          </div>
        </div>

        <AddTargetModal
          isOpen={addOpen}
          onClose={() => setAddOpen(false)}
          onCreated={refresh}
        />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
