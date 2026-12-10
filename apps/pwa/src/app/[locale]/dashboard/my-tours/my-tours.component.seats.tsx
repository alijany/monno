'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { CurrencyInput } from '@/ui/atoms/ui.currency-input';
import { IconCalendarEvent } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { FormEvent, useId, useState } from 'react';
import { toast } from 'react-toastify';
import { bookingsListPath } from '../bookings/bookings.links';
import { useSetMyTourSeats } from './my-tours.api';
import { useMyTourFormat } from './my-tours.format';
import { MY_TOUR_SEATS_MAX, MyTour, MyTourSeats } from './my-tours.types';

/**
 * Seat counts for Monno bookings (E10-7), one row per upcoming date on a tour
 * with departures, else one row for the tour. Seats, not an allotment: the
 * agency still sells elsewhere and revises the count as availability changes.
 * An empty field saves "unknown", which leaves bookings unlimited by a seat
 * count; zero means sold out. Existing holds are never affected by a change,
 * so what remains is shown beside the count.
 *
 * Each row leads with its date, because the date is how an agency finds the
 * row it came to change; the field is labelled by it for screen readers.
 */
export function MyTourSeatsList({
  tour,
  onChanged,
}: {
  tour: MyTour;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.seats');
  const fmt = useMyTourFormat();

  // A departure row carries no return date of its own; the tour's list of
  // dates does, keyed by the same departure day.
  const returnFor = (departureDate: string) =>
    tour.departures.find((departure) => departure.departureDate === departureDate)
      ?.returnDate;

  const rows = tour.departureSeats.length
    ? tour.departureSeats.map((departure) => ({
        key: departure.departureId,
        departureId: departure.departureId,
        seats: departure as MyTourSeats,
        date: fmt.dateRange(
          { iso: departure.departureDate },
          { iso: returnFor(departure.departureDate) },
        ),
      }))
    : [
        {
          key: 0,
          departureId: undefined,
          seats: tour.seats,
          date: fmt.dateRange(
            { iso: tour.departureDate, raw: tour.departureDateRaw },
            { iso: tour.returnDate, raw: tour.returnDateRaw },
          ),
        },
      ];

  return (
    <div>
      <p className="text-[12px] leading-5 text-slate-500">{t('help')}</p>
      <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
        {rows.map((row) => (
          <SeatsRow
            key={row.key}
            tourId={tour.id}
            departureId={row.departureId}
            seats={row.seats}
            date={row.date ?? fmt.unknown}
            onChanged={onChanged}
          />
        ))}
      </ul>
    </div>
  );
}

function SeatsRow({
  tourId,
  departureId,
  seats,
  date,
  onChanged,
}: {
  tourId: number;
  departureId?: number;
  seats: MyTourSeats;
  date: string;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.seats');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const { submit, isLoading } = useSetMyTourSeats(tourId);
  const saved = seats.capacity;
  const [value, setValue] = useState<number | null>(saved);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState(saved);
  // A refreshed tour (another tab, a booking) resets the field to the truth.
  if (saved !== from) {
    setFrom(saved);
    setValue(saved);
  }
  const dirty = value !== saved;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (value != null && value > MY_TOUR_SEATS_MAX) {
      setError(t('tooMany', { max: MY_TOUR_SEATS_MAX }));
      return;
    }
    setError(null);
    try {
      await submit({ capacity: value, departureId });
      onChanged();
      toast.success(value == null ? t('cleared') : t('saved'));
    } catch (cause) {
      setError(errorMessage(cause, t('saveError')));
    }
  };

  const { remaining, held } = seats;
  const status =
    saved == null
      ? t('notSet')
      : remaining === 0
        ? t('soldOut', { held: format.number(held) })
        : t('remaining', {
            remaining: format.number(remaining ?? 0),
            held: format.number(held),
          });

  return (
    <li className="px-3 py-3">
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-wrap items-center gap-x-4 gap-y-2"
      >
        <div className="flex min-w-0 grow basis-48 items-start gap-2">
          <IconCalendarEvent
            className="mt-0.5 size-4 shrink-0 text-slate-400"
            aria-hidden
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-800">
              <bdi>{date}</bdi>
            </p>
            <p
              id={`${id}-status`}
              aria-live="polite"
              className="text-[12px] leading-5 text-slate-500"
            >
              {status}
            </p>
            {/* Who holds them: the bookings of this date. */}
            {held > 0 && (
              <Link
                href={bookingsListPath({ tourId, departureId })}
                className="inline-flex min-h-8 items-center text-[12px] font-medium text-primary-700 underline decoration-primary-200 underline-offset-4 hover:decoration-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t('viewBookings')}
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-28">
            <CurrencyInput
              packageId={`${id}-seats`}
              aria-label={t('forDate', { date })}
              value={value}
              onValueChange={(next) => {
                setValue(next);
                setError(null);
              }}
              placeholder={t('placeholder')}
              aria-describedby={`${id}-status`}
              disabled={isLoading}
            />
          </div>
          {dirty && (
            <Button type="submit" size="sm" disabled={isLoading} className="min-h-11">
              {isLoading ? t('saving') : t('save')}
            </Button>
          )}
        </div>

        {error && (
          <p role="alert" className="basis-full text-sm text-red-600">
            {error}
          </p>
        )}
      </form>
    </li>
  );
}
