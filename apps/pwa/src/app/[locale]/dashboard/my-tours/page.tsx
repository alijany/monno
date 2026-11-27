'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconInfoCircle,
  IconPlaneDeparture,
  IconPlus,
  IconSearch,
  IconSearchOff,
  IconWorldWww,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { can } from '../agency/agency.types';
import { useMyAgency } from '../agency/agency.api';
import { useMyTours } from './my-tours.api';
import { MyTourCard, PendingAgencyNotice } from './my-tours.component.card';
import { MyTourFormModal } from './my-tours.component.form-modal';
import { MyTour, MyToursSort, MyToursView } from './my-tours.types';

const PAGE_SIZE = 30;

/** Operational views, ordered by the questions agencies ask most often. */
interface TourFilterOption {
  id: MyToursView;
  /** Key under `dashboard.myTours.filters`. */
  labelKey: 'active' | 'attention' | 'available' | 'filled' | 'closed';
}

const filters: TourFilterOption[] = [
  { id: 'active', labelKey: 'active' },
  { id: 'attention', labelKey: 'attention' },
  { id: 'available', labelKey: 'available' },
  { id: 'filled', labelKey: 'filled' },
  { id: 'closed', labelKey: 'closed' },
];

/**
 * "تورهای من" (E4-4) — everything the platform holds under this agency, whether
 * the crawler read it from their site or they typed it in here.
 *
 * One list, not two: to an agency a tour is a tour, and the source is a
 * property of the row rather than a reason to split the screen. What differs is
 * only who owns the row's **content** — the card reads that from
 * `canEditContent`. Capacity, at tour and option level, is theirs either way.
 */
export default function MyToursPage() {
  const t = useTranslations('dashboard.myTours');
  const [view, setView] = useState<MyToursView>('active');
  const [source, setSource] = useState('');
  const [sort, setSort] = useState<MyToursSort>('departure');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MyTour | undefined>();
  const [template, setTemplate] = useState<MyTour | undefined>();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, error, isLoading, isValidating, refresh } = useMyTours({
    q: debouncedSearch || undefined,
    view,
    source: source || undefined,
    sort,
    limit,
  });

  // Writing a tour needs `tour:write`; capacity never does. Asked by permission
  // string rather than by role, because the API owns those rules and a second
  // copy of them here is a second place for them to be wrong.
  const { data: agency } = useMyAgency();
  const canWrite = can(agency?.membership, 'tour:write');
  // Opening a tour to sales partners commits the agency to commercial terms,
  // so it is the owner's capability rather than `tour:write` (E10-2).
  const canManagePartnerOffer = can(
    agency?.membership,
    'partner-offer:write',
  );

  const hasAgency = data ? data.agencyStatus !== null : true;
  const shown = data?.items.length ?? 0;
  const isFiltered =
    !!debouncedSearch || view !== 'active' || !!source || sort !== 'departure';

  const openCreate = () => {
    setEditing(undefined);
    setTemplate(undefined);
    setFormOpen(true);
  };

  const openEdit = (tour: MyTour) => {
    setTemplate(undefined);
    setEditing(tour);
    setFormOpen(true);
  };

  const openDuplicate = (tour: MyTour) => {
    setEditing(undefined);
    setTemplate(tour);
    setFormOpen(true);
  };

  const showAll = () => {
    setView('active');
    setSource('');
    setSort('departure');
    setSearch('');
    setDebouncedSearch('');
    setLimit(PAGE_SIZE);
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow space-y-4 overflow-auto pb-2">
          <header className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {t('title')}
                </h1>
                <p className="mt-1 text-sm text-slate-600">{t('intro')}</p>
              </div>

              {hasAgency && canWrite && (
                <Button onClick={openCreate} className="gap-1.5">
                  <IconPlus className="size-4" />
                  {t('add')}
                </Button>
              )}
            </div>

            {hasAgency && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <div className="grid gap-2 lg:grid-cols-[minmax(240px,1fr)_180px_180px]">
                  <label className="relative block">
                    <span className="sr-only">{t('searchLabel')}</span>
                    <IconSearch className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setLimit(PAGE_SIZE);
                      }}
                      placeholder={t('searchPlaceholder')}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pe-3 ps-10 text-sm text-slate-700 outline-none transition focus:border-slate-500 focus:ring-1 focus:ring-slate-500"
                    />
                  </label>

                  <label>
                    <span className="sr-only">{t('sourceFilterLabel')}</span>
                    <select
                      value={source}
                      onChange={(event) => {
                        setSource(event.target.value);
                        setLimit(PAGE_SIZE);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-slate-500 focus:ring-1 focus:ring-slate-500"
                    >
                      <option value="">{t('sources.all')}</option>
                      <option value="manual">{t('sources.manual')}</option>
                      <option value="website">{t('sources.website')}</option>
                    </select>
                  </label>

                  <label>
                    <span className="sr-only">{t('sortLabel')}</span>
                    <select
                      value={sort}
                      onChange={(event) => {
                        setSort(event.target.value as MyToursSort);
                        setLimit(PAGE_SIZE);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-slate-500 focus:ring-1 focus:ring-slate-500"
                    >
                      <option value="departure">{t('sort.departure')}</option>
                      <option value="newest">{t('sort.newest')}</option>
                      <option value="updated">{t('sort.updated')}</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {filters.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={view === option.id}
                      onClick={() => {
                        setView(option.id);
                        setLimit(PAGE_SIZE);
                      }}
                      className={cn(
                        'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                        view === option.id
                          ? 'border-slate-800 bg-slate-800 text-white'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300',
                      )}
                    >
                      {t(`filters.${option.labelKey}`)}
                    </button>
                  ))}
                  {data && (
                    <span className="ms-auto text-xs text-slate-400">
                      {t('results', { count: data.total })}
                    </span>
                  )}
                </div>
              </div>
            )}
          </header>

          {/* One fact about the whole account, said once — the cards stay about
              the tours (`tour.visibility.ts`). */}
          {data?.agencyStatus && data.agencyStatus !== 'active' && (
            <PendingAgencyNotice status={data.agencyStatus} />
          )}

          {/* Said once, too: a member who may not write shouldn't have to
              discover it by pressing a button that then fails. */}
          {hasAgency && agency?.membership && !canWrite && (
            <p className="flex items-start gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-500 ring-1 ring-slate-100">
              <IconInfoCircle className="mt-0.5 size-4 shrink-0 text-slate-400" />
              {t('readOnly')}
            </p>
          )}

          <DataView
            data={data}
            error={error}
            // SWR keeps `isLoading` true across a key change even while it hands
            // back the previous page (that is what `keepPreviousData` is for), so
            // the skeleton is reserved for having nothing at all to show.
            // Without this the list still blanks on every filter and "show more".
            isLoading={isLoading && !data}
            onRetry={refresh}
            errorMessage={t('loadError')}
            className={cn(
              'space-y-3 transition-opacity',
              isValidating && data && 'opacity-60',
            )}
          >
            {/* Empty is rendered here rather than through DataView's empty
                branch: the first visit is a screen with two doors, and a filter
                that matched nothing is a different message with a different way
                out — the same choice `/dashboard/website` makes. */}
            {shown === 0 &&
              (isFiltered ? (
                <NoMatches
                  filterLabel={
                    debouncedSearch
                      ? t('searchResult', { query: debouncedSearch })
                      : t(`filters.${view}`)
                  }
                  onShowAll={showAll}
                />
              ) : (
                <EmptyState
                  hasAgency={hasAgency}
                  canWrite={canWrite}
                  onAdd={openCreate}
                />
              ))}

            {data?.items.map((tour) => (
              <MyTourCard
                key={tour.id}
                tour={tour}
                canWrite={canWrite}
                canManagePartnerOffer={canManagePartnerOffer}
                onChanged={refresh}
                onEdit={openEdit}
                onDuplicate={openDuplicate}
              />
            ))}

            {data && shown < data.total && (
              <div className="pt-1 text-center">
                <Button
                  variant="outline"
                  disabled={isValidating}
                  onClick={() => setLimit((current) => current + PAGE_SIZE)}
                  className="border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  {isValidating
                    ? t('loadingMore')
                    : t('showMore', { shown, total: data.total })}
                </Button>
              </div>
            )}
          </DataView>
        </div>

        <MyTourFormModal
          isOpen={formOpen}
          tour={editing}
          template={template}
          publishesImmediately={data?.agencyStatus === 'active'}
          onClose={() => setFormOpen(false)}
          onSaved={refresh}
        />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

/**
 * Empty is the common first visit, so it offers both doors rather than only
 * announcing emptiness: type a tour in, or hand us the site we can read them
 * from. Which one is right depends on whether the agency has a website — a
 * question this screen deliberately doesn't try to answer for them.
 */
function EmptyState({
  hasAgency,
  canWrite,
  onAdd,
}: {
  hasAgency: boolean;
  canWrite: boolean;
  onAdd: () => void;
}) {
  const t = useTranslations('dashboard.myTours.empty');
  const tPage = useTranslations('dashboard.myTours');

  if (!hasAgency) {
    return (
      <Placeholder icon={<IconPlaneDeparture className="size-10" />}>
        <p className="text-sm text-slate-600">{t('noAgencyBody')}</p>
        <Link href="/dashboard/agency" className="mt-4 inline-block">
          <Button size="sm">{t('noAgencyAction')}</Button>
        </Link>
      </Placeholder>
    );
  }

  // Neither door is this member's to open — say what the screen is for instead
  // of offering actions that would be refused.
  if (!canWrite) {
    return (
      <Placeholder icon={<IconPlaneDeparture className="size-10" />}>
        <p className="text-sm text-slate-600">{t('readOnlyBody')}</p>
      </Placeholder>
    );
  }

  return (
    <Placeholder icon={<IconPlaneDeparture className="size-10" />}>
      <p className="text-sm text-slate-600">{t('firstBody')}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button size="sm" onClick={onAdd} className="gap-1.5">
          <IconPlus className="size-4" />
          {tPage('add')}
        </Button>
        <Link href="/dashboard/agency/website">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <IconWorldWww className="size-4" />
            {t('firstWebsiteAction')}
          </Button>
        </Link>
      </div>
    </Placeholder>
  );
}

/**
 * A filter that matched nothing. Deliberately *not* the first-visit screen: an
 * agency with thirty tours being told "no tours here yet — introduce your
 * website" reads as data loss. It says what happened and offers the way back.
 */
function NoMatches({
  filterLabel,
  onShowAll,
}: {
  filterLabel: string;
  onShowAll: () => void;
}) {
  const t = useTranslations('dashboard.myTours.empty');

  return (
    <Placeholder icon={<IconSearchOff className="size-10" />}>
      <p className="text-sm text-slate-600">
        {t('filteredBody', { filter: filterLabel })}
      </p>
      <Button
        size="sm"
        variant="outline"
        onClick={onShowAll}
        className="mt-4 border-slate-200 text-slate-600 hover:bg-slate-50"
      >
        {t('filteredAction')}
      </Button>
    </Placeholder>
  );
}

function Placeholder({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-slate-200/70 bg-white px-5 py-8 text-center shadow-sm">
      <span className="mx-auto flex justify-center text-slate-300">{icon}</span>
      <div className="mt-3">{children}</div>
    </div>
  );
}
