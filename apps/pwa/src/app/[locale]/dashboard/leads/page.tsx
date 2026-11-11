'use client';

import { isolate } from '@/libs/format/format.bidi';
import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconChevronLeft,
  IconPlus,
  IconSearch,
  IconSearchOff,
  IconAddressBook,
} from '@tabler/icons-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useMyAgency } from '../agency/agency.api';
import { can } from '../agency/agency.types';
import { useLeadOptions, useLeads } from './leads.api';
import { LeadFormModal, selectClassName } from './leads.component.form-modal';
import { LeadWorkspaceTabs } from './leads.component.tabs';
import { useLeadTime, WorkStateChip } from './leads.component.follow-up';
import { ResponsibilityChip } from './leads.component.responsibility';
import { workState } from './leads.time';
import {
  LEAD_FOLLOW_UP_FILTERS,
  LEAD_RESPONSIBILITIES,
  LEAD_STATUS_FILTERS,
  LeadFollowUpFilter,
  LeadResponsibility,
  LeadStatusFilter,
  LeadSummary,
} from './leads.types';

const PAGE_SIZE = 30;

/**
 * The agency's lead workspace: every follow-up matter the team recorded, from
 * any source, with who is responsible, what is due and when it last moved.
 * Works without any connected channel — a source here is a label staff typed,
 * nothing more.
 *
 * Open leads are the default view: closing is how a matter leaves the work
 * list, and the status filter brings it back into view.
 */
export default function LeadsPage() {
  // `useSearchParams` needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <LeadsScreen />
    </Suspense>
  );
}

/** A report drill-down opens the list on the work it counted. */
function initialFilter<T extends string>(
  value: string | null,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function LeadsScreen() {
  const t = useTranslations('dashboard.leads');
  const params = useSearchParams();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [source, setSource] = useState('');
  const [responsibility, setResponsibility] = useState<LeadResponsibility>(
    () => initialFilter(params.get('responsibility'), LEAD_RESPONSIBILITIES, 'all'),
  );
  const [status, setStatus] = useState<LeadStatusFilter>(() =>
    initialFilter(params.get('status'), LEAD_STATUS_FILTERS, 'open'),
  );
  const [followUp, setFollowUp] = useState<LeadFollowUpFilter>(() =>
    initialFilter(params.get('followUp'), LEAD_FOLLOW_UP_FILTERS, 'all'),
  );
  const { timeZone } = useLeadTime();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const openForm = () => {
    setFormKey((current) => current + 1);
    setFormOpen(true);
  };

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: agency, isLoading: agencyLoading } = useMyAgency();
  const hasAgency = !!agency?.membership;
  const canWrite = can(agency?.membership, 'lead:write');

  const { data, error, isLoading, isValidating, refresh } = useLeads(
    {
      q: debouncedSearch || undefined,
      source: source || undefined,
      responsibility,
      status,
      followUp,
      tz: timeZone,
      limit,
    },
    hasAgency,
  );
  const options = useLeadOptions(hasAgency);

  const isFiltered =
    !!debouncedSearch ||
    !!source ||
    responsibility !== 'all' ||
    status !== 'open' ||
    followUp !== 'all';
  const shown = data?.items.length ?? 0;

  const clearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSource('');
    setResponsibility('all');
    setStatus('open');
    setFollowUp('all');
    setLimit(PAGE_SIZE);
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <header className="rounded-2xl border border-line bg-white p-4 pb-0 lg:p-5 lg:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                  {t('title')}
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  {t('intro')}
                </p>
              </div>
              {hasAgency && canWrite && (
                <Button onClick={openForm} className="gap-1.5">
                  <IconPlus className="size-4" aria-hidden />
                  {t('add')}
                </Button>
              )}
            </div>
            <div className="mt-3">
              <LeadWorkspaceTabs enabled={hasAgency} />
            </div>
          </header>

          {!agencyLoading && !hasAgency ? (
            <section className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
              <IconAddressBook
                className="mx-auto size-10 text-slate-300"
                aria-hidden
              />
              <p className="mt-3 text-sm leading-6 text-slate-600">
                {t('noAgency')}
              </p>
              <Link href="/dashboard/agency" className="mt-4 inline-block">
                <Button size="sm">{t('noAgencyAction')}</Button>
              </Link>
            </section>
          ) : (
            <>
              <section
                aria-label={t('searchLabel')}
                className="rounded-2xl border border-line bg-white p-4 lg:p-5"
              >
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <label className="relative col-span-2 block lg:col-span-4">
                    <span className="sr-only">{t('searchLabel')}</span>
                    <IconSearch
                      className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                      aria-hidden
                    />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setLimit(PAGE_SIZE);
                      }}
                      placeholder={t('searchPlaceholder')}
                      className="w-full rounded-xl border border-line bg-white py-2.5 pe-3 ps-10 text-sm text-slate-700 outline-none transition-colors duration-200 ease-out focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </label>

                  <label>
                    <span className="sr-only">{t('statusFilterLabel')}</span>
                    <select
                      value={status}
                      onChange={(event) => {
                        setStatus(event.target.value as LeadStatusFilter);
                        setLimit(PAGE_SIZE);
                      }}
                      className={selectClassName}
                    >
                      {LEAD_STATUS_FILTERS.map((value) => (
                        <option key={value} value={value}>
                          {t(`status.${value}`)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    <span className="sr-only">{t('followUpLabel')}</span>
                    <select
                      value={followUp}
                      onChange={(event) => {
                        setFollowUp(event.target.value as LeadFollowUpFilter);
                        setLimit(PAGE_SIZE);
                      }}
                      className={selectClassName}
                    >
                      {LEAD_FOLLOW_UP_FILTERS.map((value) => (
                        <option key={value} value={value}>
                          {t(`followUp.${value}`)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    <span className="sr-only">{t('sourceFilterLabel')}</span>
                    <select
                      value={source}
                      onChange={(event) => {
                        setSource(event.target.value);
                        setLimit(PAGE_SIZE);
                      }}
                      className={selectClassName}
                    >
                      <option value="">{t('allSources')}</option>
                      {options.data?.sourceLabels.map((label) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    <span className="sr-only">{t('responsibilityLabel')}</span>
                    <select
                      value={responsibility}
                      onChange={(event) => {
                        setResponsibility(
                          event.target.value as LeadResponsibility,
                        );
                        setLimit(PAGE_SIZE);
                      }}
                      className={selectClassName}
                    >
                      {LEAD_RESPONSIBILITIES.map((value) => (
                        <option key={value} value={value}>
                          {t(`responsibility.${value}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-3 flex min-h-8 flex-wrap items-center gap-3">
                  {data && (
                    <span className="text-[12px] text-slate-500" aria-live="polite">
                      {t('results', { count: data.total })}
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

              <section className="grow">
                <DataView
                  data={data}
                  error={error}
                  isLoading={(isLoading || agencyLoading) && !data}
                  onRetry={refresh}
                  errorMessage={t('loadError')}
                  className={cn(
                    'transition-opacity duration-200 ease-out',
                    isValidating && data && 'opacity-60',
                  )}
                >
                  {shown === 0 ? (
                    <EmptyLeads
                      filtered={isFiltered}
                      canWrite={canWrite}
                      onAdd={openForm}
                      onClear={clearFilters}
                    />
                  ) : (
                    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
                      {data?.items.map((lead) => (
                        <LeadRow key={lead.id} lead={lead} />
                      ))}
                    </ul>
                  )}

                  {data && shown < data.total && (
                    <div className="pt-3 text-center">
                      <Button
                        variant="outline"
                        disabled={isValidating}
                        onClick={() => setLimit((current) => current + PAGE_SIZE)}
                      >
                        {isValidating
                          ? t('loadingMore')
                          : t('showMore', { shown, total: data.total })}
                      </Button>
                    </div>
                  )}
                </DataView>
              </section>
            </>
          )}
        </div>

        <LeadFormModal
          key={formKey}
          isOpen={formOpen}
          options={options.data}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            refresh();
            options.refresh();
          }}
        />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function LeadRow({ lead }: { lead: LeadSummary }) {
  const t = useTranslations('dashboard.leads');
  const format = useFormatter();
  const time = useLeadTime();
  const now = useNow({ updateInterval: 60_000 });
  const action = lead.nextAction;

  return (
    <li>
      <Link
        href={`/dashboard/leads/${lead.id}`}
        className="flex min-h-11 items-center gap-3 p-4 transition-colors duration-200 ease-out hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none lg:p-5"
      >
        <div className="min-w-0 grow">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 truncate font-semibold text-slate-900">
              {lead.title}
            </span>
            <WorkStateChip state={workState(lead, now, time.timeZone)} />
            <ResponsibilityChip owner={lead.owner} />
          </div>
          {/* The decision line: what to do and by when, or how it ended. */}
          {lead.status === 'open' && action && (
            <p className="mt-1 text-[13px] leading-relaxed text-slate-700">
              <span className="break-words">
                {t('row.nextAction', { text: isolate(action.text) })}
              </span>
              {action.dueAt && (
                <span className="text-slate-500">
                  {' · '}
                  <time dateTime={action.dueAt}>
                    {time.due(action.dueAt, action.allDay)}
                  </time>
                </span>
              )}
            </p>
          )}
          {lead.status === 'closed' && (
            <p className="mt-1 text-[13px] leading-relaxed text-slate-700">
              {lead.outcomeLabel
                ? t('row.outcome', { label: isolate(lead.outcomeLabel) })
                : t('lifecycle.outcomeUnknown')}
            </p>
          )}
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-slate-500">
            <bdi>
              {lead.sourceLabel ??
                (lead.captureMethod === 'traveler_request'
                  ? t('row.fromRequest')
                  : t('row.noSource'))}
            </bdi>
            {lead.contactName && (
              <>
                <span aria-hidden>·</span>
                <bdi className="truncate">{lead.contactName}</bdi>
              </>
            )}
            {lead.owner?.available && (
              <>
                <span aria-hidden>·</span>
                <span>{t('row.owner', { name: isolate(lead.owner.name) })}</span>
              </>
            )}
            <span aria-hidden>·</span>
            <span>
              {t(`activityKind.${lead.lastActivityKind}`)}{' '}
              <time dateTime={lead.lastActivityAt}>
                {format.relativeTime(new Date(lead.lastActivityAt), now)}
              </time>
            </span>
          </p>
        </div>
        <IconChevronLeft
          className="size-4 shrink-0 text-slate-400 ltr:rotate-180"
          aria-hidden
        />
      </Link>
    </li>
  );
}

/**
 * "Nothing yet" and "nothing for these filters" are different situations with
 * different ways out: capture the first lead, or go back to the whole list.
 */
function EmptyLeads({
  filtered,
  canWrite,
  onAdd,
  onClear,
}: {
  filtered: boolean;
  canWrite: boolean;
  onAdd: () => void;
  onClear: () => void;
}) {
  const t = useTranslations('dashboard.leads');

  return (
    <div className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
      {filtered ? (
        <IconSearchOff className="mx-auto size-10 text-slate-300" aria-hidden />
      ) : (
        <IconAddressBook className="mx-auto size-10 text-slate-300" aria-hidden />
      )}
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
        {t(filtered ? 'empty.filteredBody' : 'empty.firstBody')}
      </p>
      {filtered ? (
        <Button variant="outline" size="sm" onClick={onClear} className="mt-4">
          {t('clearFilters')}
        </Button>
      ) : (
        canWrite && (
          <Button size="sm" onClick={onAdd} className="mt-4 gap-1.5">
            <IconPlus className="size-4" aria-hidden />
            {t('add')}
          </Button>
        )
      )}
    </div>
  );
}
