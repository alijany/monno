'use client';

import { useCurrencyFormatter } from '@/libs/format/format.util';
import { Button } from '@/ui/atoms';
import {
  IconChevronDown,
  IconExternalLink,
  IconPencil,
} from '@tabler/icons-react';
import { useFormatter, useLocale } from 'next-intl';
import { useState } from 'react';
import { useSetTourCapacity, useSetVariantCapacity } from './tours.api';
import { VariantEditor } from './tours.component.variant-editor';
import {
  Tour,
  TourCapacityStatus,
  TourLocationResolution,
  TourVariant,
  tourDestinationLabel,
} from './tours.types';

const capacityLabels: Record<TourCapacityStatus, string> = {
  available: 'موجود',
  filled: 'تکمیل',
  unknown: 'نامشخص',
};

const capacityStyles: Record<TourCapacityStatus, string> = {
  available: 'bg-emerald-50 text-emerald-600',
  filled: 'bg-rose-50 text-rose-600',
  unknown: 'bg-slate-100 text-slate-500',
};

/**
 * Only the two unresolved outcomes get a badge — a resolved destination needs
 * no annotation, and `pending` just means the backfill hasn't run yet.
 */
const resolutionBadges: Partial<
  Record<TourLocationResolution, { label: string; title: string; style: string }>
> = {
  ambiguous: {
    label: 'مبهم',
    title:
      'این نام به بیش از یک مکان واقعی می‌خورد؛ برای انتخاب مقصد درست نیاز به بررسی دارد.',
    style: 'bg-amber-50 text-amber-700',
  },
  unmatched: {
    label: 'ناشناخته',
    title: 'این متن به هیچ مکان شناخته‌شده‌ای نخورد.',
    style: 'bg-slate-100 text-slate-500',
  },
};

const channelLabels: Record<string, string> = {
  website: 'وب‌سایت',
  telegram: 'تلگرام',
  instagram: 'اینستاگرام',
  bot: 'بات',
  manual: 'دستی',
};

const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('fa-IR') : 'نامشخص';

const fmtDateTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('fa-IR') : '—';

/** Price is a *range* over variants (M2.5): "از X تا Y" when a range exists. */
const fmtPrice = (
  tour: Tour,
  amount: (value: number) => string,
  currency: (code: string) => string,
) => {
  if (tour.priceAmount == null) return 'نامشخص';
  const from = `${amount(tour.priceAmount)} ${currency(tour.priceCurrency)}`;
  if (tour.priceToAmount == null || tour.priceToAmount === tour.priceAmount) {
    return from;
  }
  return `از ${from} تا ${amount(tour.priceToAmount)}`;
};

const activeVariants = (tour: Tour) =>
  (tour.variants ?? []).filter((v) => v.sourceStatus !== 'removed');

/** One hotel option row inside an expanded tour's variant table (M2.5). */
function VariantRow({
  tourId,
  variant,
  onChanged,
}: {
  tourId: number;
  variant: TourVariant;
  onChanged?: () => void;
}) {
  const setVariantCapacity = useSetVariantCapacity(tourId, variant.id);
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();

  const flip = async () => {
    const status = variant.capacityStatus === 'filled' ? 'available' : 'filled';
    await setVariantCapacity.submit({ status });
    onChanged?.();
  };

  return (
    <tr className="border-b border-slate-100 last:border-0">
      <td className="py-2 px-2 text-slate-600">
        {variant.hotelName ?? 'نامشخص'}
        {variant.hotelStars != null && (
          <span className="text-amber-500 mr-1">
            {'★'.repeat(Math.min(variant.hotelStars, 5))}
          </span>
        )}
      </td>
      <td className="py-2 px-2 text-slate-500">{variant.roomBasis ?? '—'}</td>
      <td className="py-2 px-2 text-slate-700 whitespace-nowrap">
        {variant.priceAmount != null
          ? `${format.number(
              variant.priceAmount,
              'integer',
            )} ${currencyName(variant.priceCurrency)}`
          : 'نامشخص'}
      </td>
      <td className="py-2 px-2">
        <span
          className={`inline-block rounded-full px-2 py-0.5 text-[11px] ${capacityStyles[variant.capacityStatus]}`}
        >
          {capacityLabels[variant.capacityStatus]}
        </span>
      </td>
      <td className="py-2 px-2 text-left">
        <Button
          variant="outline"
          size="sm"
          onClick={flip}
          disabled={setVariantCapacity.isLoading}
        >
          {variant.capacityStatus === 'filled' ? 'تمدید شد' : 'پر شد'}
        </Button>
      </td>
    </tr>
  );
}

/**
 * Expanded row: the hotel-option (SKU) breakdown behind a tour's price
 * range, with per-option capacity flip and a full-replace edit form (M2.5).
 */
function VariantsPanel({
  tour,
  variants,
  onChanged,
}: {
  tour: Tour;
  variants: TourVariant[];
  onChanged?: () => void;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <tr className="bg-slate-50/60">
      <td colSpan={7} className="px-2 pb-3">
        <div className="rounded-xl border border-slate-100 bg-white overflow-x-auto">
          {editing ? (
            <VariantEditor
              tour={tour}
              onDone={(changed) => {
                setEditing(false);
                if (changed) onChanged?.();
              }}
            />
          ) : (
            <>
              <div className="flex justify-end p-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditing(true)}
                >
                  <IconPencil className="size-4 ml-1" />
                  ویرایش گزینه‌های هتل
                </Button>
              </div>
              <table className="w-full text-right text-[12px]">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-100">
                    <th className="py-2 px-2 font-medium">هتل</th>
                    <th className="py-2 px-2 font-medium">نوع اتاق</th>
                    <th className="py-2 px-2 font-medium">قیمت</th>
                    <th className="py-2 px-2 font-medium">ظرفیت</th>
                    <th className="py-2 px-2" />
                  </tr>
                </thead>
                <tbody>
                  {variants
                    .slice()
                    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                    .map((v) => (
                      <VariantRow
                        key={v.id}
                        tourId={tour.id}
                        variant={v}
                        onChanged={onChanged}
                      />
                    ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

/**
 * "Unknown" is rendered explicitly (نامشخص), never hidden — the product's
 * data-gap transparency rule.
 */
export function TourRow({ tour, onChanged }: { tour: Tour; onChanged?: () => void }) {
  const locale = useLocale();
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const setCapacity = useSetTourCapacity(tour.id);
  const [expanded, setExpanded] = useState(false);
  const variants = activeVariants(tour);
  const hasVariants = variants.length > 0;
  const destination = tourDestinationLabel(tour, locale);
  const resolution = tour.destinationResolution
    ? resolutionBadges[tour.destinationResolution]
    : undefined;

  const flip = async () => {
    const status = tour.capacityStatus === 'filled' ? 'available' : 'filled';
    await setCapacity.submit({ status });
    onChanged?.();
  };

  return (
    <>
      <tr className="border-b border-slate-100 last:border-0 text-sm">
        <td className="py-3 px-2">
          <div className="font-medium text-slate-700">
            {tour.title ?? destination ?? '—'}
            {tour.sourceUrl && (
              <a
                href={tour.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-block align-middle mr-1 text-slate-400 hover:text-slate-600"
              >
                <IconExternalLink className="size-4" />
              </a>
            )}
          </div>
          <div className="text-[12px] text-slate-400">
            {tour.agency?.name} · {channelLabels[tour.channel] ?? tour.channel}
          </div>
        </td>
        <td className="py-3 px-2 text-slate-600">
          <div className="flex items-center gap-1.5">
            <span>{destination ?? 'نامشخص'}</span>
            {resolution && (
              <span
                title={resolution.title}
                className={`rounded px-1.5 py-0.5 text-[11px] ${resolution.style}`}
              >
                {resolution.label}
              </span>
            )}
          </div>
          {/* The colliding places — the whole content of an ambiguity finding,
              so a reviewer doesn't have to re-derive it by hand. */}
          {!!tour.destinationResolutionCandidates?.length && (
            <div className="mt-0.5 text-[11px] text-slate-400">
              {tour.destinationResolutionCandidates
                .map((candidate) => candidate.name)
                .join(' یا ')}
            </div>
          )}
          {/* The source's own wording, when it differs from what we resolved. */}
          {destination && tour.destination && destination !== tour.destination && (
            <div className="mt-0.5 text-[11px] text-slate-400">
              متن منبع: {tour.destination}
            </div>
          )}
        </td>
        <td className="py-3 px-2 text-slate-600">
          {hasVariants ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1 text-slate-600 hover:text-slate-800"
            >
              <span>
                {variants.length > 1
                  ? `${variants.length.toLocaleString('fa-IR')} گزینه هتل`
                  : (variants[0].hotelName ?? 'نامشخص')}
              </span>
              <IconChevronDown
                className={`size-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          ) : (
            <>
              {tour.hotelName ?? 'نامشخص'}
              {tour.hotelStars != null && (
                <span className="text-amber-500 mr-1">
                  {'★'.repeat(Math.min(tour.hotelStars, 5))}
                </span>
              )}
            </>
          )}
        </td>
        <td className="py-3 px-2 text-slate-600 whitespace-nowrap">
          {fmtDate(tour.departureDate)}
          {tour.nights != null && (
            <div className="text-[12px] text-slate-400">
              {tour.nights.toLocaleString('fa-IR')} شب
            </div>
          )}
        </td>
        <td className="py-3 px-2 text-slate-700 whitespace-nowrap">
          {fmtPrice(
            tour,
            (value) => format.number(value, 'integer'),
            currencyName,
          )}
        </td>
        <td className="py-3 px-2">
          <span
            className={`inline-block rounded-full px-2 py-0.5 text-[12px] ${capacityStyles[tour.capacityStatus]}`}
          >
            {capacityLabels[tour.capacityStatus]}
          </span>
          <div className="text-[11px] text-slate-400 mt-1">
            تایید: {fmtDateTime(tour.capacityConfirmedAt)}
          </div>
        </td>
        <td className="py-3 px-2 text-left">
          <Button
            variant="outline"
            size="sm"
            onClick={flip}
            disabled={setCapacity.isLoading}
          >
            {tour.capacityStatus === 'filled' ? 'تمدید شد' : 'پر شد'}
          </Button>
        </td>
      </tr>
      {expanded && hasVariants && (
        <VariantsPanel tour={tour} variants={variants} onChanged={onChanged} />
      )}
    </>
  );
}

export function TourList({
  tours,
  onChanged,
}: {
  tours: Tour[];
  onChanged?: () => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-right">
        <thead>
          <tr className="text-[12px] text-slate-400 border-b border-slate-100">
            <th className="py-2 px-2 font-medium">تور</th>
            <th className="py-2 px-2 font-medium">مقصد</th>
            <th className="py-2 px-2 font-medium">هتل</th>
            <th className="py-2 px-2 font-medium">رفت</th>
            <th className="py-2 px-2 font-medium">قیمت</th>
            <th className="py-2 px-2 font-medium">ظرفیت</th>
            <th className="py-2 px-2" />
          </tr>
        </thead>
        <tbody>
          {tours.map((tour) => (
            <TourRow key={tour.id} tour={tour} onChanged={onChanged} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
