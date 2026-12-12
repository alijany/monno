'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { formatStars, onSaleTone, soldOutTone } from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, ToggleSwitch } from '@/ui/atoms';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import {
  setDeparturesAvailability,
  useRefreshMyTours,
  useSetMyVariantAvailability,
} from './my-tours.api';
import { useMyTourFormat } from './my-tours.format';
import { MyTour, MyTourVariant } from './my-tours.types';

/** Long enough to read the toast, notice the mistake and reach the button. */
const UNDO_MS = 10_000;

/** The shared capacity chip: one shape for the list row and the tour page. */
export function CapacityChip({
  soldOut,
  className,
}: {
  soldOut: boolean;
  className?: string;
}) {
  const fmt = useMyTourFormat();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
        soldOut ? soldOutTone : onSaleTone,
        className,
      )}
    >
      {fmt.availabilityLabel(soldOut)}
    </span>
  );
}

/**
 * «باز برای فروش» for one date or one hotel option. It saves as it is flipped,
 * and shows the new position while that is in flight; a refusal puts it back
 * and is reported to the row, which has the room to say it. Capacity is a
 * member's job on every tour, crawled or not, so it never asks for `tour:write`.
 */
export function SaleSwitch({
  soldOut,
  label,
  onSave,
  onError,
}: {
  soldOut: boolean;
  /** The accessible name: the visible words, then what they apply to. */
  label: string;
  /** Resolves once the saved state is back on screen. */
  onSave: (soldOut: boolean) => Promise<unknown>;
  onError: (message: string | null) => void;
}) {
  const t = useTranslations('dashboard.myTours.sale');
  const errorMessage = useApiErrorMessage();
  const [saving, setSaving] = useState<boolean | null>(null);

  const change = async (open: boolean) => {
    // Ignored rather than disabled: disabling the focused switch would drop a
    // keyboard user back to the top of the page.
    if (saving !== null) return;
    setSaving(open);
    onError(null);
    try {
      await onSave(!open);
    } catch (cause) {
      onError(errorMessage(cause, t('saveError')));
    }
    setSaving(null);
  };

  return (
    <ToggleSwitch
      checked={saving ?? !soldOut}
      onChange={change}
      label={t('open')}
      labelClass="text-[12px] text-slate-600"
      aria-label={label}
      onColor="bg-emerald-500"
      // The track is 24px tall; the target around it is 44.
      className="min-h-11 shrink-0 [&>button]:before:absolute [&>button]:before:-inset-x-1 [&>button]:before:-inset-y-2.5 [&>button]:before:content-['']"
    />
  );
}

/**
 * The one act an agency comes to the list for. «پر شد» marks every open date
 * full and offers to undo exactly that; reopening is immediate only when there
 * is a single date to reopen. Anything else — several dates, a date filled by
 * its bookings, hotels that are all full — is a choice, so it opens the tour.
 */
export function CapacityAction({
  tour,
  className,
}: {
  tour: MyTour;
  className?: string;
}) {
  const t = useTranslations('dashboard.myTours.card');
  const errorMessage = useApiErrorMessage();
  const fmt = useMyTourFormat();
  const refresh = useRefreshMyTours();
  const [isSaving, setSaving] = useState(false);
  const headline = fmt.headline(tour);

  const save = async (departureIds: number[], soldOut: boolean) => {
    await setDeparturesAvailability(tour.id, { departureIds, soldOut });
    await refresh();
  };

  const markFull = async () => {
    const departureIds = tour.departures
      .filter((departure) => !departure.markedSoldOut)
      .map((departure) => departure.id);
    setSaving(true);
    try {
      await save(departureIds, true);
      // Not tied to this row: it may have left the list by the time it is used.
      const undo = async () => {
        try {
          await save(departureIds, false);
          toast.success(t('toastUndone', { tour: headline }));
        } catch (error) {
          toast.error(errorMessage(error, t('toastError')));
        }
      };
      toast.success(
        ({ closeToast }) => (
          <div className="flex grow flex-wrap items-center justify-between gap-x-3">
            <span>{t('toastFilled', { tour: headline })}</span>
            <button
              type="button"
              onClick={() => {
                closeToast();
                void undo();
              }}
              className="min-h-11 rounded-lg px-2 text-sm font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('undo')}
            </button>
          </div>
        ),
        { autoClose: UNDO_MS, closeOnClick: false },
      );
    } catch (error) {
      toast.error(errorMessage(error, t('toastError')));
    }
    setSaving(false);
  };

  const reopen = async (departureId: number) => {
    setSaving(true);
    try {
      await save([departureId], false);
      toast.success(t('toastReopened', { tour: headline }));
    } catch (error) {
      toast.error(errorMessage(error, t('toastError')));
    }
    setSaving(false);
  };

  const [only, ...others] = tour.departures;
  const reopensHere =
    only?.markedSoldOut &&
    !others.length &&
    only.remaining !== 0 &&
    (!tour.variants.length || tour.variants.some((option) => !option.soldOut));

  if (tour.soldOut && !reopensHere) {
    return (
      <Link
        href={`/dashboard/my-tours/${tour.id}`}
        aria-label={t('actionFor', { action: t('manageDates'), tour: headline })}
        className={cn(
          'inline-flex min-h-11 items-center rounded-lg border border-line px-3 font-semibold text-slate-700 transition-colors duration-200 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:px-3.5',
          className,
        )}
      >
        {t('manageDates')}
      </Link>
    );
  }

  const action = tour.soldOut ? t('markAvailable') : t('markFilled');
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={() => (tour.soldOut ? reopen(only.id) : markFull())}
      disabled={isSaving}
      aria-label={t('actionFor', { action, tour: headline })}
      className={cn('min-h-11', className)}
    >
      {action}
    </Button>
  );
}

/**
 * Hotel options, each with its own switch beside its price. A tour sells out
 * one hotel at a time far more often than all at once, so this is the other
 * half of availability — for every date, which the section says above it.
 */
export function VariantList({
  tourId,
  variants,
  isSettled,
}: {
  tourId: number;
  variants: MyTourVariant[];
  isSettled: boolean;
}) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {variants.map((variant) => (
        <VariantRow
          key={variant.id}
          tourId={tourId}
          variant={variant}
          isSettled={isSettled}
        />
      ))}
    </ul>
  );
}

function VariantRow({
  tourId,
  variant,
  isSettled,
}: {
  tourId: number;
  variant: MyTourVariant;
  isSettled: boolean;
}) {
  const t = useTranslations('dashboard.myTours.sale');
  const fmt = useMyTourFormat();
  const refresh = useRefreshMyTours();
  const { submit } = useSetMyVariantAvailability(tourId, variant.id);
  const [error, setError] = useState<string | null>(null);
  const hotel = variant.hotelName?.trim() || fmt.unknown;

  return (
    <li className="px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-800">
            <span>
              <bdi>{hotel}</bdi>
              {formatStars(variant.hotelStars) && (
                <span className="ms-1 text-amber-500">
                  {formatStars(variant.hotelStars)}
                </span>
              )}
            </span>
            {variant.soldOut && <CapacityChip soldOut />}
          </p>
          <p className="mt-0.5 text-[12px] text-slate-500">
            {variant.roomBasis && (
              <>
                <bdi>{variant.roomBasis}</bdi>
                <span aria-hidden> · </span>
              </>
            )}
            {variant.priceAmount != null
              ? fmt.amount(variant.priceAmount, variant.priceCurrency)
              : fmt.unknown}
            {variant.priceAmount != null &&
              variant.priceAddOnAmount != null &&
              ` + ${fmt.amount(variant.priceAddOnAmount, variant.priceAddOnCurrency)}`}
          </p>
        </div>

        {!isSettled && (
          <div className="ms-auto">
            <SaleSwitch
              soldOut={variant.soldOut}
              label={t('openHotel', {
                hotel: [hotel, variant.roomBasis?.trim()]
                  .filter(Boolean)
                  .join(' '),
              })}
              onSave={async (soldOut) => {
                await submit({ soldOut });
                await refresh();
              }}
              onError={setError}
            />
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </li>
  );
}
