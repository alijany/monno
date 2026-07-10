'use client';

import { Button } from '@/ui/atoms';
import { IconExternalLink } from '@tabler/icons-react';
import { useSetTourCapacity } from './tours.api';
import { Tour, TourCapacityStatus } from './tours.types';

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

const fmtPrice = (tour: Tour) =>
  tour.priceAmount != null
    ? `${tour.priceAmount.toLocaleString('fa-IR')} ${tour.priceCurrency === 'IRT' ? 'تومان' : tour.priceCurrency}`
    : 'نامشخص';

/**
 * "Unknown" is rendered explicitly (نامشخص), never hidden — the product's
 * data-gap transparency rule.
 */
export function TourRow({ tour, onChanged }: { tour: Tour; onChanged?: () => void }) {
  const setCapacity = useSetTourCapacity(tour.id);

  const flip = async () => {
    const status = tour.capacityStatus === 'filled' ? 'available' : 'filled';
    await setCapacity.submit({ status });
    onChanged?.();
  };

  return (
    <tr className="border-b border-slate-100 last:border-0 text-sm">
      <td className="py-3 px-2">
        <div className="font-medium text-slate-700">
          {tour.title ?? tour.destination ?? '—'}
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
        {tour.destination ?? 'نامشخص'}
      </td>
      <td className="py-3 px-2 text-slate-600">
        {tour.hotelName ?? 'نامشخص'}
        {tour.hotelStars != null && (
          <span className="text-amber-500 mr-1">
            {'★'.repeat(Math.min(tour.hotelStars, 5))}
          </span>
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
        {fmtPrice(tour)}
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
