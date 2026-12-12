'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { formatStars, onSaleTone, soldOutTone } from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { useTranslations } from 'next-intl';
import { toast } from 'react-toastify';
import {
  useSetMyDeparturesAvailability,
  useSetMyVariantAvailability,
} from './my-tours.api';
import { useMyTourFormat } from './my-tours.format';
import { MyTour, MyTourVariant } from './my-tours.types';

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
 * «پر شد» / «ظرفیت باز شد» for the whole tour — the one act an agency comes to
 * the list for, so it is the one action the row keeps. Capacity is a member's
 * job on every tour, crawled or not, so it never asks for `tour:write`.
 *
 * A tour keeps no capacity of its own: «پر شد» marks every open date full, and
 * reopening clears the marks. A tour sold out by its bookings or its hotel
 * options has no mark to clear, so it offers nothing here.
 */
export function CapacityToggle({
  tour,
  onChanged,
  quiet,
  className,
}: {
  tour: MyTour;
  onChanged: () => void;
  /** A list of thirty rows can't carry thirty primary buttons. */
  quiet?: boolean;
  className?: string;
}) {
  const t = useTranslations('dashboard.myTours.card');
  const errorMessage = useApiErrorMessage();
  const setAvailability = useSetMyDeparturesAvailability(tour.id);
  const reopens = tour.soldOut;
  const departureIds = tour.departures
    .filter((departure) => departure.markedSoldOut === reopens)
    .map((departure) => departure.id);
  if (!departureIds.length) return null;

  const flip = async () => {
    try {
      await setAvailability.submit({ departureIds, soldOut: !reopens });
      onChanged();
      toast.success(reopens ? t('toastAvailable') : t('toastFilled'));
    } catch (error) {
      toast.error(errorMessage(error, t('toastError')));
    }
  };

  return (
    <Button
      size="sm"
      variant={reopens || quiet ? 'outline' : 'primary'}
      onClick={flip}
      disabled={setAvailability.isLoading}
      className={cn(
        'min-h-11',
        (reopens || quiet) && 'border-line text-slate-700 hover:bg-canvas',
        className,
      )}
    >
      {reopens ? t('markAvailable') : t('markFilled')}
    </Button>
  );
}

/**
 * Hotel options, each with its own capacity. A tour sells out one hotel at a
 * time far more often than all at once, so this flip is the fine-grained half
 * of the same act as the tour-level button — and, like it, works on a crawled
 * tour: the channel decides who owns *content*, never capacity.
 */
export function VariantList({
  tourId,
  variants,
  isSettled,
  onChanged,
}: {
  tourId: number;
  variants: MyTourVariant[];
  isSettled: boolean;
  onChanged: () => void;
}) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {variants.map((variant) => (
        <VariantRow
          key={variant.id}
          tourId={tourId}
          variant={variant}
          isSettled={isSettled}
          onChanged={onChanged}
        />
      ))}
    </ul>
  );
}

function VariantRow({
  tourId,
  variant,
  isSettled,
  onChanged,
}: {
  tourId: number;
  variant: MyTourVariant;
  isSettled: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.card');
  const errorMessage = useApiErrorMessage();
  const fmt = useMyTourFormat();
  const setAvailability = useSetMyVariantAvailability(tourId, variant.id);
  const { soldOut } = variant;

  const flip = async () => {
    try {
      await setAvailability.submit({ soldOut: !soldOut });
      onChanged();
      toast.success(
        soldOut ? t('toastVariantAvailable') : t('toastVariantFilled'),
      );
    } catch (error) {
      toast.error(errorMessage(error, t('toastError')));
    }
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 text-sm">
      <div className="min-w-0">
        <p className="text-slate-800">
          <bdi>{variant.hotelName?.trim() || fmt.unknown}</bdi>
          {formatStars(variant.hotelStars) && (
            <span className="ms-1 text-amber-500">
              {formatStars(variant.hotelStars)}
            </span>
          )}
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

      <div className="ms-auto flex items-center gap-2">
        <CapacityChip soldOut={soldOut} />
        {!isSettled && (
          <Button
            size="sm"
            variant="outline"
            onClick={flip}
            disabled={setAvailability.isLoading}
            aria-label={t('variantFlipLabel', {
              action: soldOut
                ? t('variantMarkAvailable')
                : t('variantMarkFilled'),
              hotel:
                variant.hotelName?.trim() ||
                variant.roomBasis?.trim() ||
                fmt.unknown,
            })}
            className="min-h-11 border-line text-slate-600 hover:bg-canvas"
          >
            {soldOut ? t('variantMarkAvailable') : t('variantMarkFilled')}
          </Button>
        )}
      </div>
    </li>
  );
}
