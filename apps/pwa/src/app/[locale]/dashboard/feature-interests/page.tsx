'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconBulb, IconRefresh, IconSearch } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { FEATURE_KEYS, FEATURE_PILOTS } from '../features/features.types';
import {
  useAdminFeatureInterests,
  useFeatureInterestSummary,
} from './feature-interests.api';
import { FeatureInterestList } from './feature-interests.component.list';
import { FeatureInterestSummaryPanel } from './feature-interests.component.summary';
import {
  EMPTY_FEATURE_INTEREST_FILTERS,
  FEATURE_FOLLOW_UPS,
  FeatureInterestFilters,
} from './feature-interests.types';

const PAGE_SIZE = 20;

const selectClassName =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition-colors duration-200 ease-out focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary';

/**
 * Platform follow-up on agencies' requests for future Instagram capabilities,
 * with the current evidence snapshot for the founder's decision. Separate from
 * the demo/support inquiry inbox: these rows are typed relations to real
 * agencies, and nothing here changes what the product makes available.
 */
export default function FeatureInterestsPage() {
  const t = useTranslations('dashboard.featureInterests');
  const format = useFormatter();
  const [filters, setFilters] = useState<FeatureInterestFilters>(
    EMPTY_FEATURE_INTEREST_FILTERS,
  );
  const [agencySearch, setAgencySearch] = useState('');
  const [offset, setOffset] = useState(0);
  const list = useAdminFeatureInterests(filters, PAGE_SIZE, offset);
  const summary = useFeatureInterestSummary();

  // Typing narrows the agency filter after a short pause, not per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) =>
        current.agency === agencySearch.trim()
          ? current
          : { ...current, agency: agencySearch.trim() },
      );
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [agencySearch]);

  const setFilter = <K extends keyof FeatureInterestFilters>(
    key: K,
    value: FeatureInterestFilters[K],
  ) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setOffset(0);
  };

  const isFiltered = Object.values(filters).some(Boolean) || !!agencySearch;
  const clearFilters = () => {
    setFilters(EMPTY_FEATURE_INTEREST_FILTERS);
    setAgencySearch('');
    setOffset(0);
  };

  const refresh = () => {
    list.refresh();
    summary.refresh();
  };

  const total = list.data?.total ?? 0;
  const from = total ? offset + 1 : 0;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.featureInterests.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <header className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                {t('title')}
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                {t('intro')}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={refresh} className="gap-1.5">
              <IconRefresh className="size-4" stroke={1.8} aria-hidden />
              {t('refresh')}
            </Button>
          </header>

          <FeatureInterestSummaryPanel summary={summary} />

          <section
            aria-label={t('filtersLabel')}
            className="rounded-2xl border border-line bg-white p-4 lg:p-5"
          >
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <label className="relative col-span-2 block lg:col-span-4">
                <span className="sr-only">{t('agencySearchLabel')}</span>
                <IconSearch
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                  aria-hidden
                />
                <input
                  type="search"
                  value={agencySearch}
                  onChange={(event) => setAgencySearch(event.target.value)}
                  placeholder={t('agencySearchPlaceholder')}
                  maxLength={120}
                  className="w-full rounded-xl border border-line bg-white py-2.5 pe-3 ps-10 text-sm text-slate-700 outline-none transition-colors duration-200 ease-out focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
              <label>
                <span className="sr-only">{t('featureFilterLabel')}</span>
                <select
                  value={filters.feature}
                  onChange={(event) =>
                    setFilter('feature', event.target.value as FeatureInterestFilters['feature'])
                  }
                  className={selectClassName}
                >
                  <option value="">{t('allFeatures')}</option>
                  {FEATURE_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {t(`features.${key}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">{t('interestFilterLabel')}</span>
                <select
                  value={filters.interest}
                  onChange={(event) =>
                    setFilter('interest', event.target.value as FeatureInterestFilters['interest'])
                  }
                  className={selectClassName}
                >
                  <option value="">{t('allInterest')}</option>
                  <option value="interested">{t('interest.interested')}</option>
                  <option value="withdrawn">{t('interest.withdrawn')}</option>
                </select>
              </label>
              <label>
                <span className="sr-only">{t('pilot.label')}</span>
                <select
                  value={filters.pilot}
                  onChange={(event) =>
                    setFilter('pilot', event.target.value as FeatureInterestFilters['pilot'])
                  }
                  className={selectClassName}
                >
                  <option value="">{t('allPilot')}</option>
                  {FEATURE_PILOTS.map((pilot) => (
                    <option key={pilot} value={pilot}>
                      {t(`pilot.${pilot}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">{t('followUpFilterLabel')}</span>
                <select
                  value={filters.followUp}
                  onChange={(event) =>
                    setFilter('followUp', event.target.value as FeatureInterestFilters['followUp'])
                  }
                  className={selectClassName}
                >
                  <option value="">{t('allFollowUp')}</option>
                  {FEATURE_FOLLOW_UPS.map((value) => (
                    <option key={value} value={value}>
                      {t(`followUp.${value}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-3 flex min-h-8 flex-wrap items-center gap-3">
              {list.data && (
                <span className="text-[12px] text-slate-500" aria-live="polite">
                  {t('results', { count: total })}
                </span>
              )}
              {isFiltered && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-lg px-2 py-1 text-[13px] font-medium text-primary-700 transition-colors duration-200 ease-out hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t('clearFilters')}
                </button>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white">
            <DataView
              data={list.data}
              error={list.error}
              isLoading={list.isLoading}
              isEmpty={(loaded) => !loaded.items.length}
              emptyMessage={isFiltered ? t('emptyFiltered') : t('empty')}
              emptyIcon={<IconBulb className="size-7" stroke={1.6} />}
              errorMessage={t('loadError')}
              retryText={t('retry')}
              onRetry={list.refresh}
              variant="inline"
            >
              {list.data && (
                <>
                  <FeatureInterestList items={list.data.items} onChanged={refresh} />
                  {total > PAGE_SIZE && (
                    <nav
                      aria-label={t('pagination.label')}
                      className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-4 lg:p-5"
                    >
                      <span className="text-[12px] text-slate-500">
                        {t('pagination.range', {
                          from: format.number(from),
                          to: format.number(to),
                          total: format.number(total),
                        })}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={offset === 0}
                          onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                        >
                          {t('pagination.previous')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={offset + PAGE_SIZE >= total}
                          onClick={() => setOffset(offset + PAGE_SIZE)}
                        >
                          {t('pagination.next')}
                        </Button>
                      </div>
                    </nav>
                  )}
                </>
              )}
            </DataView>
          </section>
        </div>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
