'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { CurrencyInput } from '@/ui/atoms/ui.currency-input';
import { useFormatter, useTranslations } from 'next-intl';
import { FormEvent, useId, useState } from 'react';
import { toast } from 'react-toastify';
import { useSetMyTourSeats } from './my-tours.api';
import { MY_TOUR_SEATS_MAX, MyTour } from './my-tours.types';

/**
 * The departure's seat count for Veravoy bookings (E10-7), edited in place.
 * Seats, not an allotment: the agency still sells elsewhere and revises the
 * count as availability changes. An empty field saves "unknown", which sends
 * bookings to the agency for a quote; zero means sold out. Existing holds are
 * never affected by a change, so remaining is shown beside the count.
 */
export function MyTourSeatsField({
  tour,
  onChanged,
}: {
  tour: MyTour;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.seats');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const { submit, isLoading } = useSetMyTourSeats(tour.id);
  const saved = tour.seats.capacity;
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
      await submit({ capacity: value });
      onChanged();
      toast.success(value == null ? t('cleared') : t('saved'));
    } catch (cause) {
      setError(errorMessage(cause, t('saveError')));
    }
  };

  const { remaining, held } = tour.seats;
  const status =
    saved == null
      ? t('unknown')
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
      className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-2 rounded-2xl border border-line bg-canvas/60 p-3"
    >
      <div className="w-32">
        <CurrencyInput
          label={t('label')}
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
