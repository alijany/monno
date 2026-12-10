'use client';

import { Link } from '@/i18n/i18n.navigation';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { useFormatter, useTranslations } from 'next-intl';
import { useAgencyBookings } from './bookings/bookings.api';
import { BookingRow } from './bookings/bookings.component.row';
import { bookingsListPath } from './bookings/bookings.links';
import { BOOKING_VIEWS } from './bookings/bookings.types';

const PREVIEW = 3;

/**
 * Bookings on the front door (E10-7): how many wait on the agency, the first
 * few by deadline, and the other views as counts. A booking waiting on the
 * agency has a clock — a paid one is refunded when it runs out — so while one
 * exists the card leads the page (`urgent`); otherwise it follows the tour
 * overview as a summary. Both placements read the same request.
 *
 * Absent for an agency that has never had a booking: bookings only arrive on
 * tours open to sales partners, and an empty card would only repeat that.
 */
export function BookingsCard({ placement }: { placement: 'urgent' | 'summary' }) {
  const t = useTranslations('dashboard.home.bookings');
  const tViews = useTranslations('dashboard.bookings.views');
  const format = useFormatter();
  const { data, error, isLoading, refresh } = useAgencyBookings(
    { view: 'action' },
    PREVIEW,
  );

  // A failed read is reported once, in the summary position.
  if (error && !data) {
    return placement === 'summary' ? (
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
        errorMessage={t('loadError')}
      />
    ) : null;
  }
  if (!data) return null;

  const { counts } = data;
  if (BOOKING_VIEWS.every((view) => counts[view] === 0)) return null;
  const waiting = counts.action;
  if ((placement === 'urgent') !== waiting > 0) return null;

  const others = BOOKING_VIEWS.filter(
    (view) => view !== 'action' && view !== 'closed' && counts[view] > 0,
  );

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-700">
            {waiting > 0
              ? t('waiting', { count: waiting, amount: format.number(waiting) })
              : t('noneWaiting')}
          </p>
        </div>
        <Link
          href={bookingsListPath({ view: waiting > 0 ? 'action' : undefined })}
          className="shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Button size="sm" variant="outline">
            {t('all')}
          </Button>
        </Link>
      </div>

      {data.items.length > 0 && (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
          {data.items.map((booking) => (
            <BookingRow key={booking.reference} booking={booking} from="/dashboard" />
          ))}
        </ul>
      )}
      {waiting > data.items.length && (
        <p className="mt-2 text-[12px] text-slate-500">
          {t('more', { amount: format.number(waiting - data.items.length) })}
        </p>
      )}

      {others.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {others.map((view) => (
            <li key={view}>
              <Link
                href={bookingsListPath({ view })}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-slate-50 px-3 text-[13px] text-slate-700 ring-1 ring-line transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {tViews(view)}
                <span className="font-semibold">{format.number(counts[view])}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
