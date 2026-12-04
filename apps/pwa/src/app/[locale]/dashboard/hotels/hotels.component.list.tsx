'use client';

import { locationDisplayName } from '@/libs/locations/locations.util';
import { Button } from '@/ui/atoms';
import { IconMapPin, IconMapPinOff } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { AdminHotel } from './hotels.types';

/** "Kish · Hormozgan · Iran" in the reader's language. */
export function HotelPlace({ hotel }: { hotel: Pick<AdminHotel, 'city'> }) {
  const locale = useLocale();
  const { city } = hotel;
  return (
    <>
      {[city, city.province, city.country]
        .filter((place) => !!place)
        .map((place) => locationDisplayName(place, locale))
        .join(' · ')}
    </>
  );
}

/** The other names a hotel goes by, beside its display name. */
export function hotelOtherNames(hotel: Pick<AdminHotel, 'name' | 'nameFa' | 'nameEn'>) {
  return [hotel.nameFa, hotel.nameEn].filter(
    (name): name is string => !!name && name !== hotel.name,
  );
}

/** Who proposed a hotel still under review, or what a linked one became. */
export function HotelStatusBadge({
  hotel,
}: {
  hotel: Pick<AdminHotel, 'status' | 'proposedBy' | 'linkedTo'>;
}) {
  const t = useTranslations('dashboard.hotels.status');
  if (hotel.status === 'pending') {
    return (
      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 ring-1 ring-sky-100">
        {t('pending', { agency: hotel.proposedBy?.name ?? '—' })}
      </span>
    );
  }
  if (hotel.status === 'linked' && hotel.linkedTo) {
    return (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
        {t('linked', { name: hotel.linkedTo.name, id: hotel.linkedTo.id })}
      </span>
    );
  }
  return null;
}

export function HotelList({
  hotels,
  onEdit,
}: {
  hotels: AdminHotel[];
  onEdit: (hotel: AdminHotel) => void;
}) {
  const t = useTranslations('dashboard.hotels.list');
  const namad = useTranslations('dashboard.hotels.namad');

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {hotels.map((hotel) => {
        const hasPin = hotel.latitude !== null;
        return (
          <li key={hotel.id} className="flex items-center gap-3 p-4 lg:p-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2 className="font-semibold text-slate-900" dir="auto">
                  {hotel.name}
                </h2>
                {hotelOtherNames(hotel).map((name) => (
                  <span key={name} dir="auto" className="text-sm text-slate-600">
                    {name}
                  </span>
                ))}
                {hotel.stars !== null && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-100">
                    {t('stars', { count: hotel.stars })}
                  </span>
                )}
                <HotelStatusBadge hotel={hotel} />
                {hotel.namadCode && (
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-800">
                    {namad('pinSources.namad')} <bdi>{hotel.namadCode}</bdi>
                    {hotel.reviewState === 'pending' && <> · {namad('category.pending')}</>}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13px] font-medium text-slate-700">
                <HotelPlace hotel={hotel} />
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  {hasPin ? (
                    <IconMapPin className="size-3.5" aria-hidden="true" />
                  ) : (
                    <IconMapPinOff className="size-3.5" aria-hidden="true" />
                  )}
                  {t(hasPin ? 'pin' : 'noPin')}
                </span>
                {hotel.address && (
                  <span dir="auto" className="min-w-0 truncate">
                    {hotel.address}
                  </span>
                )}
                <span>{t('id', { id: hotel.id })}</span>
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 shrink-0"
              onClick={() => onEdit(hotel)}
              aria-label={t(hotel.status === 'pending' ? 'reviewLabel' : 'editLabel', {
                name: hotel.name,
              })}
            >
              {t(hotel.status === 'pending' ? 'review' : 'edit')}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
