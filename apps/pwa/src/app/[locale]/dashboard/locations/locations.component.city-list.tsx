'use client';

import { locationDisplayName } from '@/libs/locations/locations.util';
import { Button } from '@/ui/atoms';
import { useLocale, useTranslations } from 'next-intl';
import { PriorityBadge } from './locations.component.priority';
import { AdminCity } from './locations.types';

export function CityList({
  cities,
  onEdit,
}: {
  cities: AdminCity[];
  onEdit: (city: AdminCity) => void;
}) {
  const t = useTranslations('dashboard.locations');
  const locale = useLocale();

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {cities.map((city) => (
        <li key={city.id} className="flex items-center gap-3 p-4 lg:p-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-slate-900">
                {city.nameFa ?? (
                  <span className="text-slate-500">{t('list.noPersianName')}</span>
                )}
              </h2>
              <span dir="ltr" className="text-sm text-slate-700">
                {city.nameEn}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${
                  city.source === 'manual'
                    ? 'bg-sky-50 text-sky-700 ring-sky-100'
                    : 'bg-slate-50 text-slate-600 ring-slate-200'
                }`}
              >
                {t(`source.${city.source}`)}
              </span>
              {city.overriddenFields.length > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                  {t('list.edited')}
                </span>
              )}
              <PriorityBadge value={city.searchPriority} />
            </div>
            <p className="mt-1 text-[12px] text-slate-500">
              {locationDisplayName(city.country, locale)}
              <span aria-hidden="true"> · </span>
              {city.province
                ? locationDisplayName(city.province, locale)
                : t('list.noProvince')}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 shrink-0"
            onClick={() => onEdit(city)}
            aria-label={t('list.editLabel', { name: locationDisplayName(city, locale) })}
          >
            {t('list.edit')}
          </Button>
        </li>
      ))}
    </ul>
  );
}
