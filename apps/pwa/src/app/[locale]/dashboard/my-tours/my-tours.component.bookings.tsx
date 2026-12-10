'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { IconChevronLeft } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useAgencyBookings } from '../bookings/bookings.api';
import { BookingRow } from '../bookings/bookings.component.row';
import { bookingsListPath } from '../bookings/bookings.links';
import { BOOKING_VIEWS } from '../bookings/bookings.types';

const PREVIEW = 3;

/**
 * This tour's bookings (E10-7), beside the tour: the ones waiting on the agency
 * first, then each view as a count that opens the bookings list narrowed to
 * this tour. Absent until the tour has had a booking.
 */
export function TourBookingsPanel({ tourId }: { tourId: number }) {
  const t = useTranslations('dashboard.myTours.detail.bookings');
  const tViews = useTranslations('dashboard.bookings.views');
  const format = useFormatter();
  const { data } = useAgencyBookings({ view: 'action', tourId }, PREVIEW);

  if (!data || BOOKING_VIEWS.every((view) => data.counts[view] === 0)) {
    return null;
  }
  const from = `/dashboard/my-tours/${tourId}`;

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">{t('title')}</h2>
        <Link
          href={bookingsListPath({ tourId })}
          className="-my-2 -me-2 inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-primary-700 transition-colors duration-200 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t('all')}
        </Link>
      </div>

      {data.items.length > 0 && (
        <ul className="mb-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
          {data.items.map((booking) => (
            <BookingRow
              key={booking.reference}
              booking={booking}
              from={from}
              hideTour
              compact
            />
          ))}
        </ul>
      )}

      <ul className="divide-y divide-line text-[13px]">
        {BOOKING_VIEWS.map((view) => (
          <li key={view}>
            <Link
              href={bookingsListPath({ view, tourId })}
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="text-slate-600">{tViews(view)}</span>
              <span className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'font-semibold',
                    view === 'action' && data.counts.action > 0
                      ? 'text-primary-700'
                      : 'text-slate-800',
                  )}
                >
                  {format.number(data.counts[view])}
                </span>
                <IconChevronLeft className="size-3.5 text-slate-400 ltr:rotate-180" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
