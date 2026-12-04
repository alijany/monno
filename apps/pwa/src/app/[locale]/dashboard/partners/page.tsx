'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { IconRefresh, IconSearch, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';
import { usePartners } from './partners.api';
import { CreatePartnerButton } from './partners.component.create-modal';
import { PartnerList } from './partners.component.list';
import {
  DEFAULT_PARTNER_FILTER,
  PARTNER_QUEUE_FILTERS,
  PARTNER_QUEUE_PAGE_SIZE,
  parsePartnerFilter,
  PartnerQueueFilter,
} from './partners.types';

/**
 * The sales-partner directory (E10-1), for staff. Every partner and
 * application, searchable; opening one leads to its detail page, where the
 * decision is recorded. The pending queue is a filter here, not the whole job.
 */
export default function PartnersPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.partners.roles}>
      <DashboardLayout>
        {/* `useSearchParams` needs a Suspense boundary in the App Router. */}
        <Suspense fallback={null}>
          <Partners />
        </Suspense>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

/** Inside the guard, so nothing is requested for a reader it turns away. */
function Partners() {
  const t = useTranslations('partner.admin');
  const format = useFormatter();
  const params = useSearchParams();
  // Seeded from the URL the detail page's back link hands back, so returning
  // lands on the list the operator left rather than a reset one.
  const [filter, setFilter] = useState<PartnerQueueFilter>(() =>
    parsePartnerFilter(params.get('filter')),
  );
  const [page, setPage] = useState(() =>
    Math.max(1, Number(params.get('page') ?? 1) || 1),
  );
  const [search, setSearch] = useState(() => params.get('q')?.trim() ?? '');
  const [draft, setDraft] = useState(search);
  const { data, error, isLoading, refresh } = usePartners(filter, page, search);

  const countFor = (item: PartnerQueueFilter) =>
    data
      ? item === 'all'
        ? Object.values(data.counts).reduce((sum, count) => sum + count, 0)
        : data.counts[item]
      : undefined;

  const applySearch = (next: string) => {
    setSearch(next);
    setPage(1);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    applySearch(draft.trim());
  };

  const linkParams = new URLSearchParams();
  if (filter !== DEFAULT_PARTNER_FILTER) linkParams.set('filter', filter);
  if (search) linkParams.set('q', search);
  if (page > 1) linkParams.set('page', String(page));

  const emptyMessage = search
    ? t('empty.search', { query: search })
    : filter === 'all'
      ? t('empty.all')
      : filter === 'pending'
        ? t('empty.pending')
        : t('empty.other');

  return (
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
        <div className="flex flex-wrap items-center gap-2">
          <CreatePartnerButton />
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            className="min-h-11 gap-1.5"
          >
            <IconRefresh className="size-4" aria-hidden />
            {t('refresh')}
          </Button>
        </div>
      </header>

      <div className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
        <form
          role="search"
          onSubmit={onSubmit}
          className="flex items-center gap-2 rounded-xl border border-line px-3 focus-within:ring-1 focus-within:ring-primary"
        >
          <IconSearch className="size-4 shrink-0 text-slate-400" aria-hidden />
          <label htmlFor="partner-search" className="sr-only">
            {t('search.label')}
          </label>
          <input
            id="partner-search"
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t('search.placeholder')}
            className="min-w-0 grow bg-transparent py-2.5 text-sm outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setDraft('');
                applySearch('');
              }}
              aria-label={t('search.clear')}
              className="inline-flex size-9 items-center justify-center rounded-lg text-slate-400 hover:bg-canvas hover:text-slate-700"
            >
              <IconX className="size-4" aria-hidden />
            </button>
          )}
          <Button type="submit" size="sm" variant="secondary">
            {t('search.submit')}
          </Button>
        </form>

        <div
          role="group"
          aria-label={t('title')}
          className="flex flex-wrap items-center gap-2"
        >
          {PARTNER_QUEUE_FILTERS.map((item) => {
            const count = countFor(item);
            const selected = filter === item;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setFilter(item);
                  setPage(1);
                }}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                  selected
                    ? 'bg-primary text-primary-ink'
                    : 'text-slate-600 hover:bg-canvas',
                )}
              >
                {t(`filters.${item}`)}
                {count !== undefined && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px]',
                      selected ? 'bg-white/60' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {format.number(count)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grow overflow-auto">
        <DataView
          data={data}
          error={error}
          isLoading={isLoading}
          isEmpty={(loaded) => !loaded?.items.length}
          errorTitle={t('errorTitle')}
          emptyMessage={emptyMessage}
          onRetry={refresh}
        >
          {data?.items && (
            <PartnerList
              partners={data.items}
              linkParams={linkParams.toString()}
            />
          )}
          {data && data.total > PARTNER_QUEUE_PAGE_SIZE && (
            <Pagination
              className="mt-4"
              itemPerPage={PARTNER_QUEUE_PAGE_SIZE}
              page={page}
              totalCount={data.total}
              onNavigate={(next) => {
                setPage(next);
                return '#';
              }}
            />
          )}
        </DataView>
      </div>
    </div>
  );
}
