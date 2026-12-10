'use client';

import { tourOrderTone } from '@/components/booking/booking.constants';
import { Link } from '@/i18n/i18n.navigation';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { IconChevronLeft, IconClockHour4 } from '@tabler/icons-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { bookingHref } from './bookings.links';
import { AgencyBookingSummary } from './bookings.types';

/** Under this, a deadline is shown as urgent. */
const URGENT_MS = 6 * 60 * 60 * 1000;

/**
 * A paid immediate booking the agency has not finalized yet. Its status is
 * `paid`, but for the agency it is the most urgent thing on the list: a
 * missed deadline refunds the traveler.
 */
export const awaitingFinal = (booking: AgencyBookingSummary) =>
  booking.status === 'paid' && !booking.finalConfirmedAt;

/**
 * The status as the agency reads it. Two states are named from the agency's
 * side: a quote request asks *them* for a price, and an unfinalized payment
 * asks *them* to confirm — the shared labels say that from the traveler's.
 */
export function useBookingStatus() {
  const tBooking = useTranslations('booking');
  const t = useTranslations('dashboard.bookings.agencyStatus');

  return (booking: AgencyBookingSummary) => {
    if (awaitingFinal(booking)) {
      return {
        label: t('paidAwaiting'),
        tone: 'bg-amber-50 text-amber-700 ring-amber-100',
      };
    }
    if (booking.status === 'requested') {
      return { label: t('requested'), tone: tourOrderTone.requested };
    }
    return {
      label: tBooking(`status.${booking.status}`),
      tone: tourOrderTone[booking.status],
    };
  };
}

/**
 * One booking in a list: who, how many and in what state; then the trip; then
 * the deadline the agency works against, at the row's end where the eye lands
 * when scanning for urgency.
 */
export function BookingRow({
  booking,
  from,
  hideTour = false,
  compact = false,
}: {
  booking: AgencyBookingSummary;
  /** Where the booking's back link returns to. */
  from?: string;
  /** The list is already one tour's; repeating its title says nothing. */
  hideTour?: boolean;
  /**
   * In a narrow column: keep the phone layout at every width, since the
   * breakpoints follow the window rather than the column.
   */
  compact?: boolean;
}) {
  const t = useTranslations('dashboard.bookings');
  const tBooking = useTranslations('booking');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const status = useBookingStatus()(booking);

  const trip = [
    !hideTour && (booking.tour.title ?? t('tourUnknown')),
    booking.tour.departureDate &&
      t('departs', {
        date: format.dateTime(new Date(booking.tour.departureDate), 'full'),
      }),
    booking.variantLabel,
  ].filter(Boolean) as string[];

  return (
    <li>
      <Link
        href={bookingHref(booking.reference, from)}
        className={cn(
          'flex min-h-11 items-center gap-3 transition-colors duration-200 ease-out hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
          compact ? 'p-3' : 'p-4 lg:p-5',
        )}
      >
        {/* On a phone the money and the clock take their own line; from `sm`
            they sit at the row's end. */}
        <div
          className={cn(
            'flex min-w-0 grow flex-col gap-2',
            !compact && 'sm:flex-row sm:items-center sm:gap-3',
          )}
        >
          <div className="min-w-0 grow">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 truncate font-semibold text-slate-900">
                <bdi>{booking.travelerName ?? t('travelerUnnamed')}</bdi>
              </span>
              <span className="text-[13px] text-slate-500">
                {tBooking('orders.travelers', { count: booking.travelerCount })}
              </span>
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                  status.tone,
                )}
              >
                {status.label}
              </span>
            </div>
            {trip.length > 0 && (
              <p className="mt-1 text-[13px] leading-5 text-slate-600">
                {trip.map((part, index) => (
                  <span key={index}>
                    {index > 0 && <span aria-hidden> · </span>}
                    <bdi>{part}</bdi>
                  </span>
                ))}
              </p>
            )}
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-slate-500">
              <span dir="ltr" className="font-mono">
                {booking.reference}
              </span>
              <span aria-hidden>·</span>
              <time dateTime={booking.createdAt}>
                {t('received', {
                  when: format.relativeTime(new Date(booking.createdAt), now),
                })}
              </time>
            </p>
          </div>

          <div
            className={cn(
              'flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1',
              !compact && 'sm:flex-col sm:items-end sm:text-end',
            )}
          >
            {booking.amountMinor != null && (
              <span className="whitespace-nowrap text-sm font-semibold text-slate-800">
                {format.number(booking.amountMinor, 'integer')}{' '}
                <span className="text-[12px] font-normal text-slate-500">
                  {currencyName(booking.currencyCode ?? 'IRT')}
                </span>
              </span>
            )}
            <BookingDeadline booking={booking} now={now} />
          </div>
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
 * The clock that applies to this booking, if one is running: the agency's
 * final-decision deadline, or the traveler's payment deadline. A quote request
 * has none — it waits on the agency without a timer.
 */
function BookingDeadline({
  booking,
  now,
}: {
  booking: AgencyBookingSummary;
  now: Date;
}) {
  const t = useTranslations('dashboard.bookings.rowDeadline');
  const format = useFormatter();

  const [kind, iso] = awaitingFinal(booking)
    ? (['decide', booking.finalDecisionDeadline] as const)
    : (booking.status === 'awaiting_payment' ||
        booking.status === 'confirmed') &&
      booking.paymentDeadline
    ? (['pay', booking.paymentDeadline] as const)
    : [null, null];
  if (!kind || !iso) return null;

  const deadline = new Date(iso);
  const left = deadline.getTime() - now.getTime();
  const when = format.relativeTime(deadline, now);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap text-[12px]',
        kind === 'decide' && left < URGENT_MS
          ? 'font-semibold text-amber-700'
          : 'text-slate-500',
      )}
    >
      <IconClockHour4 className="size-3.5" aria-hidden />
      <time dateTime={iso}>
        {left > 0 ? t(kind, { when }) : t(`${kind}Passed`)}
      </time>
    </span>
  );
}
