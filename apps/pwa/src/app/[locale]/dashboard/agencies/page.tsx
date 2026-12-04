'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconRefresh, IconSearch } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Fragment, Suspense, useMemo, useState } from 'react';
import { useAgenciesForReview } from './agencies.api';
import { CreateAgencyButton } from './agencies.component.create-modal';
import { AgencyList } from './agencies.component.list';
import {
  AgencyReviewItem,
  DEFAULT_QUEUE_FILTER,
  parseQueueFilter,
  QUEUE_FILTERS,
  QueueFilter,
} from './agencies.types';

/**
 * The agency directory, for staff. Every agency, findable by name, phone,
 * owner or website; opening one leads to its detail page, where the two
 * decisions (activation E4-9, website review E4-10) are recorded.
 *
 * The pending and unreviewed-website queues are filters on this list rather
 * than the page's whole job — they still lead the filter row after «همه».
 */
export default function AgenciesPage() {
  // `useSearchParams` needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <AgenciesScreen />
    </Suspense>
  );
}

function AgenciesScreen() {
  const t = useTranslations('dashboard.agencies');
  const search = useSearchParams();
  // Seeded from the URL the detail page's back link hands back, so returning
  // lands on the list the operator left rather than a reset one.
  const [filter, setFilter] = useState<QueueFilter>(() =>
    parseQueueFilter(search.get('filter')),
  );
  const [query, setQuery] = useState(() => search.get('q') ?? '');
  const { data, error, isLoading, refresh } = useAgenciesForReview(filter);

  const trimmed = query.trim();
  const items = useMemo(
    () => (data?.items ?? []).filter((agency) => matches(agency, trimmed)),
    [data, trimmed],
  );

  const listParams = new URLSearchParams();
  if (filter !== DEFAULT_QUEUE_FILTER) listParams.set('filter', filter);
  if (trimmed) listParams.set('q', trimmed);

  const emptyMessage = trimmed
    ? t('empty.search', { query: trimmed })
    : filter === 'all'
      ? t('empty.all')
      : filter === 'pending'
        ? t('empty.pending')
        : filter === 'website-pending'
          ? t('empty.websitePending')
          : t('empty.other');

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.agencies.roles}>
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
            <div className="flex flex-wrap items-center gap-2">
              <CreateAgencyButton />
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
          </header>

          <div className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
            <Input
              icon={<IconSearch className="size-4" />}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('search.placeholder')}
              aria-label={t('search.label')}
              type="search"
            />

            {/* Two questions, one selection. The divider is load-bearing: the
                chip after it asks about an *address*, and most of the rows it
                returns belong to agencies the chips before it call done. */}
            <div className="flex flex-wrap items-center gap-2">
              {QUEUE_FILTERS.map((item, index) => (
                <Fragment key={item.id}>
                  {item.group === 'website' &&
                    QUEUE_FILTERS[index - 1]?.group === 'agency' && (
                      <span
                        aria-hidden
                        className="mx-1 h-5 w-px shrink-0 bg-line"
                      />
                    )}
                  <button
                    type="button"
                    aria-pressed={filter === item.id}
                    onClick={() => setFilter(item.id)}
                    className={cn(
                      'min-h-9 rounded-xl px-3 py-1.5 text-[13px] font-medium transition-colors',
                      filter === item.id
                        ? 'bg-primary text-primary-ink'
                        : 'text-slate-600 hover:bg-canvas',
                    )}
                  >
                    {t(`filters.${item.id}`)}
                  </button>
                </Fragment>
              ))}
            </div>
          </div>

          <div className="flex grow flex-col gap-3 overflow-auto">
            {data && (
              <p className="text-[12px] text-slate-500" aria-live="polite">
                {t('count', { count: items.length })}
              </p>
            )}
            <DataView
              data={data ? { items } : undefined}
              error={error}
              isLoading={isLoading}
              isEmpty={(loaded) => !loaded.items.length}
              emptyMessage={emptyMessage}
              onRetry={refresh}
            >
              <AgencyList agencies={items} linkParams={listParams.toString()} />
            </DataView>
          </div>
        </div>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

/** Name, phone, owner or website address — the ways staff refer to an agency. */
function matches(agency: AgencyReviewItem, query: string) {
  if (!query) return true;
  const needle = query.toLowerCase();
  return [agency.name, agency.phone, agency.owner, agency.website?.url]
    .filter(Boolean)
    .some((value) => value!.toLowerCase().includes(needle));
}
