'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import {
  TOUR_ORDER_STATUSES,
  TourOrderStatus,
  tourOrderTone,
} from '@/components/booking/booking.constants';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { isolate } from '@/libs/format/format.bidi';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconChevronLeft, IconTicket } from '@tabler/icons-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useMyAgency } from '../agency/agency.api';
import { useAgencyBookings } from './bookings.api';
import { AgencyBookingSummary } from './bookings.types';

const PAGE_SIZE = 20;

/**
 * Travelers' bookings of this agency's tours (E10-7), by status. A quote
 * request waits here for the agency's price or decline; a checkout holds its
 * seats until it is paid (brief 034) or its deadline passes.
 */
export default function BookingsPage() {
  const t = useTranslations('dashboard.bookings');
  const tBooking = useTranslations('booking');
  const format = useFormatter();
  const [status, setStatus] = useState<TourOrderStatus>('requested');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { data: agency, isLoading: agencyLoading } = useMyAgency();
  const hasAgency = !!agency?.membership;
  const { data, error, isLoading, isValidating, refresh } = useAgencyBookings(
    status,
    limit,
    hasAgency,
  );
  const shown = data?.items.length ?? 0;

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
          </header>

          {!agencyLoading && !hasAgency ? (
            <section className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
              <p className="text-sm leading-6 text-slate-600">{t('noAgency')}</p>
              <Link href="/dashboard/agency" className="mt-4 inline-block">
                <Button size="sm">{t('noAgencyAction')}</Button>
              </Link>
            </section>
          ) : (
            <>
              <div
                role="group"
                aria-label={t('statusLabel')}
                className="flex gap-2 overflow-x-auto rounded-2xl border border-line bg-white p-2"
              >
                {TOUR_ORDER_STATUSES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={status === value}
                    onClick={() => {
                      setStatus(value);
                      setLimit(PAGE_SIZE);
                    }}
                    className={cn(
                      'flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      status === value
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-slate-600 hover:bg-canvas',
                    )}
                  >
                    {tBooking(`status.${value}`)}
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
                      <IconTicket className="mx-auto size-10 text-slate-300" aria-hidden />
                      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
                        {t('empty', { status: tBooking(`status.${status}`) })}
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
                      {data?.items.map((booking) => (
                        <BookingRow key={booking.reference} booking={booking} />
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
                        {t('showMore', { shown, total: data.total })}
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

function BookingRow({ booking }: { booking: AgencyBookingSummary }) {
  const t = useTranslations('dashboard.bookings');
  const tBooking = useTranslations('booking');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const now = useNow({ updateInterval: 60_000 });

  return (
    <li>
      <Link
        href={`/dashboard/bookings/${booking.reference}`}
        className="flex min-h-11 items-center gap-3 p-4 transition-colors duration-200 ease-out hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none lg:p-5"
      >
        <div className="min-w-0 grow">
          <div className="flex flex-wrap items-center gap-2">
            <span dir="auto" className="min-w-0 truncate font-semibold text-slate-900">
              {booking.tour.title ?? t('tourUnknown')}
            </span>
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                tourOrderTone[booking.status],
              )}
            >
              {tBooking(`status.${booking.status}`)}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-slate-500">
            <span dir="ltr" className="font-mono">{booking.reference}</span>
            <span aria-hidden>·</span>
            <span>{tBooking('orders.travelers', { count: booking.travelerCount })}</span>
            {booking.tour.departureDate && (
              <>
                <span aria-hidden>·</span>
                <span className="whitespace-nowrap">
                  {t('departs', {
                    date: format.dateTime(new Date(booking.tour.departureDate), 'full'),
                  })}
                </span>
              </>
            )}
            {booking.variantLabel && (
              <>
                <span aria-hidden>·</span>
                <span>{isolate(booking.variantLabel)}</span>
              </>
            )}
            {booking.amountMinor != null && (
              <>
                <span aria-hidden>·</span>
                <span className="whitespace-nowrap">
                  {format.number(booking.amountMinor, 'integer')}{' '}
                  {currencyName(booking.currencyCode ?? 'IRT')}
                </span>
              </>
            )}
            <span aria-hidden>·</span>
            <time dateTime={booking.createdAt}>
              {t('received', {
                when: format.relativeTime(new Date(booking.createdAt), now),
              })}
            </time>
          </p>
        </div>
        <IconChevronLeft className="size-4 shrink-0 text-slate-400 ltr:rotate-180" aria-hidden />
      </Link>
    </li>
  );
}
