'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { isolate } from '@/libs/format/format.bidi';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconChevronLeft, IconInbox } from '@tabler/icons-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useMyAgency } from '../../agency/agency.api';
import { LeadWorkspaceTabs } from '../leads.component.tabs';
import { useTravelerRequests } from '../leads.requests.api';
import {
  TRAVELER_REQUEST_STATUSES,
  TravelerRequestStatus,
  TravelerRequestSummary,
  travelerRequestTone,
} from '../leads.requests.types';

const PAGE_SIZE = 20;

/**
 * Traveler requests addressed to this agency from its public tour pages. A
 * request here is not yet a lead: staff accept it into one, or reject it, and
 * either way it stays listed as what arrived.
 */
export default function TravelerRequestsPage() {
  // `useSearchParams` needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <TravelerRequestsScreen />
    </Suspense>
  );
}

function TravelerRequestsScreen() {
  const t = useTranslations('dashboard.leads.requests');
  const params = useSearchParams();
  const tLeads = useTranslations('dashboard.leads');
  const format = useFormatter();
  // A report drill-down may name the status it counted.
  const [status, setStatus] = useState<TravelerRequestStatus>(() => {
    const value = params.get('status') as TravelerRequestStatus | null;
    return value && TRAVELER_REQUEST_STATUSES.includes(value) ? value : 'pending';
  });
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { data: agency, isLoading: agencyLoading } = useMyAgency();
  const hasAgency = !!agency?.membership;
  const { data, error, isLoading, isValidating, refresh } = useTravelerRequests(
    status,
    limit,
    hasAgency,
  );
  const shown = data?.items.length ?? 0;

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <header className="rounded-2xl border border-line bg-white p-4 pb-0 lg:p-5 lg:pb-0">
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
              {tLeads('title')}
            </h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
            <div className="mt-3">
              <LeadWorkspaceTabs enabled={hasAgency} />
            </div>
          </header>

          {!agencyLoading && !hasAgency ? (
            <section className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
              <p className="text-sm leading-6 text-slate-600">{tLeads('noAgency')}</p>
              <Link href="/dashboard/agency" className="mt-4 inline-block">
                <Button size="sm">{tLeads('noAgencyAction')}</Button>
              </Link>
            </section>
          ) : (
            <>
              <div
                role="group"
                aria-label={t('statusLabel')}
                className="flex flex-wrap gap-2 rounded-2xl border border-line bg-white p-2"
              >
                {TRAVELER_REQUEST_STATUSES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={status === value}
                    onClick={() => {
                      setStatus(value);
                      setLimit(PAGE_SIZE);
                    }}
                    className={cn(
                      'flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      status === value
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-slate-600 hover:bg-canvas',
                    )}
                  >
                    {t(`status.${value}`)}
                    {data && (
                      <span className="rounded-full bg-white px-1.5 text-[11px] text-slate-500 ring-1 ring-line">
                        {format.number(data.counts[value])}
                      </span>
                    )}
                  </button>
                ))}
              </div>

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
                    <div className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
                      <IconInbox className="mx-auto size-10 text-slate-300" aria-hidden />
                      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
                        {t(`empty.${status}`)}
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
                      {data?.items.map((request) => (
                        <RequestRow key={request.id} request={request} />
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
                          ? tLeads('loadingMore')
                          : t('showMore', { shown, total: data.total })}
                      </Button>
                    </div>
                  )}
                </DataView>
              </section>
            </>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function RequestRow({ request }: { request: TravelerRequestSummary }) {
  const t = useTranslations('dashboard.leads.requests');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });

  return (
    <li>
      <Link
        href={`/dashboard/leads/requests/${request.id}`}
        className="flex min-h-11 items-center gap-3 p-4 transition-colors duration-200 ease-out hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none lg:p-5"
      >
        <div className="min-w-0 grow">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 truncate font-semibold text-slate-900">
              {request.contactName ? (
                <bdi>{request.contactName}</bdi>
              ) : (
                <span dir="ltr">{request.phone}</span>
              )}
            </span>
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                travelerRequestTone[request.status],
              )}
            >
              {t(`status.${request.status}`)}
            </span>
          </div>
          {request.messagePreview && (
            <p dir="auto" className="mt-1 line-clamp-2 text-start text-[13px] leading-relaxed text-slate-700">
              {request.messagePreview}
            </p>
          )}
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-slate-500">
            <span>
              {t('row.tour', {
                title: isolate(request.tour.title ?? t('tourUnknown')),
              })}
            </span>
            {!request.tour.publiclyListed && (
              <>
                <span aria-hidden>·</span>
                <span className="text-amber-700">{t('tourNotListed')}</span>
              </>
            )}
            <span aria-hidden>·</span>
            <time dateTime={request.submittedAt}>
              {t('row.received', {
                when: format.relativeTime(new Date(request.submittedAt), now),
              })}
            </time>
          </p>
        </div>
        <IconChevronLeft className="size-4 shrink-0 text-slate-400 ltr:rotate-180" aria-hidden />
      </Link>
    </li>
  );
}
