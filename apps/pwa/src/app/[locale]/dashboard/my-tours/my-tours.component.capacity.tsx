'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { capacityTones, formatStars } from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { useTranslations } from 'next-intl';
import { toast } from 'react-toastify';
import { useSetMyTourCapacity, useSetMyVariantCapacity } from './my-tours.api';
import { useMyTourFormat } from './my-tours.format';
import { MyTour, MyTourVariant, TourCapacity } from './my-tours.types';

/** The shared capacity chip: one shape for the list row and the tour page. */
export function CapacityChip({
  status,
  className,
}: {
  status: TourCapacity;
  className?: string;
}) {
  const fmt = useMyTourFormat();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
        capacityTones[status],
        className,
      )}
    >
      {fmt.capacityLabel(status)}
    </span>
  );
}

/**
 * «پر شد» / «ظرفیت باز شد» for the whole tour — the one act an agency comes to
 * the list for, so it is the one action the row keeps. Capacity is a member's
 * job on every tour, crawled or not, so it never asks for `tour:write`.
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
  const setCapacity = useSetMyTourCapacity(tour.id);
  const isFilled = tour.capacityStatus === 'filled';

  const flip = async () => {
    try {
      await setCapacity.submit({ status: isFilled ? 'available' : 'filled' });
      onChanged();
      toast.success(isFilled ? t('toastAvailable') : t('toastFilled'));
    } catch (error) {
      toast.error(errorMessage(error, t('toastError')));
    }
  };

  return (
    <Button
      size="sm"
      variant={isFilled || quiet ? 'outline' : 'primary'}
      onClick={flip}
      disabled={setCapacity.isLoading}
      className={cn(
        'min-h-11',
        (isFilled || quiet) && 'border-line text-slate-700 hover:bg-canvas',
        className,
      )}
    >
      {isFilled ? t('markAvailable') : t('markFilled')}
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
  const setCapacity = useSetMyVariantCapacity(tourId, variant.id);
  const isFilled = variant.capacityStatus === 'filled';

  const flip = async () => {
    try {
      await setCapacity.submit({ status: isFilled ? 'available' : 'filled' });
      onChanged();
      toast.success(
        isFilled ? t('toastVariantAvailable') : t('toastVariantFilled'),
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
        <CapacityChip status={variant.capacityStatus} />
        {!isSettled && (
          <Button
            size="sm"
            variant="outline"
            onClick={flip}
            disabled={setCapacity.isLoading}
            aria-label={t('variantFlipLabel', {
              action: isFilled
                ? t('variantMarkAvailable')
                : t('variantMarkFilled'),
              hotel:
                variant.hotelName?.trim() ||
                variant.roomBasis?.trim() ||
                fmt.unknown,
            })}
            className="min-h-11 border-line text-slate-600 hover:bg-canvas"
          >
            {isFilled ? t('variantMarkAvailable') : t('variantMarkFilled')}
          </Button>
        )}
      </div>
    </li>
  );
}
