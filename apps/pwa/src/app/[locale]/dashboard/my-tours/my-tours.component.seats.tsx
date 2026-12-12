'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { CurrencyInput } from '@/ui/atoms/ui.currency-input';
import { IconCalendarEvent } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { FormEvent, useId, useState } from 'react';
import { toast } from 'react-toastify';
import { bookingsListPath } from '../bookings/bookings.links';
import {
  setDeparturesAvailability,
  useRefreshMyTours,
  useSetMyTourSeats,
} from './my-tours.api';
import { CapacityChip, SaleSwitch } from './my-tours.component.capacity';
import { useMyTourFormat } from './my-tours.format';
import { MY_TOUR_SEATS_MAX, MyTour, MyTourDeparture } from './my-tours.types';

/**
 * «Can this date still be sold, and how many seats?», one row per upcoming
 * date (E10-12); a tour that announces no date has one undated row. The switch
 * is the agency's own word and saves at once. The count is seats for Monno
 * bookings, not an allotment: typed, so it has its own save, and empty means
 * bookings are not limited by a count.
 *
 * Each row leads with its date, because the date is how an agency finds the
 * row it came to change; both controls are labelled by it for screen readers.
 */
export function MyTourDateList({ tour }: { tour: MyTour }) {
  const t = useTranslations('dashboard.myTours.seats');
  const fmt = useMyTourFormat();

  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {tour.departures.map((departure) => (
        <DateRow
          key={departure.id}
          tourId={tour.id}
          departure={departure}
          date={
            fmt.dateRange(
              { iso: departure.departureDate, raw: departure.departureDateRaw },
              { iso: departure.returnDate, raw: departure.returnDateRaw },
            ) ?? t('undated')
          }
        />
      ))}
    </ul>
  );
}

function DateRow({
  tourId,
  departure,
  date,
}: {
  tourId: number;
  departure: MyTourDeparture;
  date: string;
}) {
  const t = useTranslations('dashboard.myTours.seats');
  const tSale = useTranslations('dashboard.myTours.sale');
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const refresh = useRefreshMyTours();
  const { submit, isLoading } = useSetMyTourSeats(tourId);
  const saved = departure.capacity;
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
    if (!dirty || isLoading) return;
    if (value != null && value > MY_TOUR_SEATS_MAX) {
      setError(t('tooMany', { max: MY_TOUR_SEATS_MAX }));
      return;
    }
    setError(null);
    try {
      await submit({ departureId: departure.id, capacity: value });
      await refresh();
      toast.success(value == null ? t('cleared') : t('saved'));
    } catch (cause) {
      setError(errorMessage(cause, t('saveError')));
    }
  };

  const { held, remaining, markedSoldOut } = departure;
  // Seats left on a date that is switched off can't be sold, so they go unsaid.
  const left = markedSoldOut || !remaining ? null : remaining;
  const facts =
    held > 0
      ? left != null
        ? t('bookedLeft', { held, remaining: left })
        : t('booked', { held })
      : left != null
        ? t('left', { remaining: left })
        : t('noBookings');
  // Switched on and still full: the count is what to change, not the switch.
  const why = markedSoldOut
    ? t('closed')
    : remaining === 0
      ? held > 0
        ? t('fullByBookings')
        : t('zero')
      : null;

  return (
    <li className="px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
          <IconCalendarEvent
            className="size-4 shrink-0 text-slate-400"
            aria-hidden
          />
          <bdi id={`${id}-date`}>{date}</bdi>
          {departure.soldOut && <CapacityChip soldOut />}
        </p>
        <div className="ms-auto">
          <SaleSwitch
            soldOut={markedSoldOut}
            label={tSale('openDate', { date })}
            onSave={async (soldOut) => {
              await setDeparturesAvailability(tourId, {
                departureIds: [departure.id],
                soldOut,
              });
              await refresh();
            }}
            onError={setError}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div
          id={`${id}-status`}
          aria-live="polite"
          className="min-w-0 grow basis-40 text-[12px] leading-5 text-slate-500"
        >
          {held > 0 ? (
            // Who holds them: the bookings of this date.
            <Link
              href={bookingsListPath({ tourId, departureId: departure.id })}
              className="inline-flex min-h-8 items-center font-medium text-primary-700 underline decoration-primary-200 underline-offset-4 hover:decoration-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {facts}
            </Link>
          ) : (
            <p>{facts}</p>
          )}
          {why && <p>{why}</p>}
        </div>

        <form
          onSubmit={onSubmit}
          noValidate
          className="flex flex-wrap items-center gap-2"
        >
          <label
            id={`${id}-label`}
            htmlFor={`${id}-seats`}
            className="text-[12px] text-slate-600"
          >
            {t('count')}
          </label>
          <div className="w-24">
            <CurrencyInput
              packageId={`${id}-seats`}
              aria-labelledby={`${id}-label ${id}-date`}
              aria-describedby={`${id}-status`}
              value={value}
              onValueChange={(next) => {
                setValue(next);
                setError(null);
              }}
              placeholder={t('placeholder')}
              // Not `disabled`, which would drop focus from a field just
              // submitted with Enter.
              readOnly={isLoading}
            />
          </div>
          {dirty && (
            <Button
              type="submit"
              size="sm"
              disabled={isLoading}
              className="min-h-11"
            >
              {isLoading ? t('saving') : t('save')}
            </Button>
          )}
        </form>
      </div>

      {error && (
        <p role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </li>
  );
}
