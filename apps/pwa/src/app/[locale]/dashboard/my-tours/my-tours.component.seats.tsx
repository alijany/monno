'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { CurrencyInput } from '@/ui/atoms/ui.currency-input';
import { useFormatter, useTranslations } from 'next-intl';
import { FormEvent, useId, useState } from 'react';
import { toast } from 'react-toastify';
import { useSetMyTourSeats } from './my-tours.api';
import { MY_TOUR_SEATS_MAX, MyTour, MyTourSeats } from './my-tours.types';

/**
 * Seat counts for Monno bookings (E10-7), edited in place: one per upcoming
 * date on a tour with departures, else one for the tour. Seats, not an
 * allotment: the agency still sells elsewhere and revises the count as
 * availability changes. An empty field saves "unknown", which leaves bookings
 * unlimited by a seat count; zero means sold out. Existing holds are never
 * affected by a change, so remaining is shown beside the count.
 */
export function MyTourSeatsField({
  tour,
  onChanged,
  plain,
}: {
  tour: MyTour;
  onChanged: () => void;
  /** Inside a section that already names it: no box, no repeated title. */
  plain?: boolean;
}) {
  const t = useTranslations('dashboard.myTours.seats');
  const format = useFormatter();
  const panel = plain
    ? 'mt-3'
    : 'mt-3 rounded-2xl border border-line bg-canvas/60 p-3';

  if (!tour.departureSeats.length) {
    return (
      <div className={panel}>
        <SeatsForm
          tourId={tour.id}
          seats={tour.seats}
          label={t('label')}
          unknownText={t('unknown')}
          onChanged={onChanged}
        />
      </div>
    );
  }

  return (
    <div className={panel}>
      {!plain && (
        <p className="text-[13px] font-semibold text-slate-800">{t('departuresTitle')}</p>
      )}
      <p className="mt-0.5 text-[12px] leading-5 text-slate-500">{t('departuresHelp')}</p>
      <ul className="mt-2 divide-y divide-line">
        {tour.departureSeats.map((departure) => (
          <li key={departure.departureId} className="py-2 last:pb-0">
            <SeatsForm
              tourId={tour.id}
              departureId={departure.departureId}
              seats={departure}
              label={t('forDate', {
                date: format.dateTime(new Date(departure.departureDate), 'full'),
              })}
              unknownText={t('notSet')}
              onChanged={onChanged}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function SeatsForm({
  tourId,
  departureId,
  seats,
  label,
  unknownText,
  onChanged,
}: {
  tourId: number;
  departureId?: number;
  seats: MyTourSeats;
  label: string;
  unknownText: string;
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
      ? unknownText
      : remaining === 0
        ? t('soldOut', { held: format.number(held) })
        : t('remaining', {
            remaining: format.number(remaining ?? 0),
            held: format.number(held),
          });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-wrap items-end gap-x-3 gap-y-2"
    >
      <div className={departureId ? 'w-60' : 'w-32'}>
        <CurrencyInput
          label={label}
          packageId={`${id}-seats`}
          value={value}
          onValueChange={(next) => {
            setValue(next);
            setError(null);
          }}
          placeholder={t('placeholder')}
          aria-describedby={`${id}-status`}
          error={error ?? undefined}
          disabled={isLoading}
        />
      </div>
      {dirty && (
        <Button type="submit" size="sm" disabled={isLoading}>
          {isLoading ? t('saving') : t('save')}
        </Button>
      )}
      <p
        id={`${id}-status`}
        aria-live="polite"
        className="min-w-0 basis-full text-[12px] leading-5 text-slate-500 sm:basis-auto sm:pb-2"
      >
        {status}
      </p>
    </form>
  );
}
