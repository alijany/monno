'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useAdminCountries, useUpdateCountryPriority } from './locations.api';
import { PriorityBadge, PrioritySelect } from './locations.component.priority';
import { AdminCountry, SearchPriority } from './locations.types';

const SELECT =
  'min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 sm:w-44';

/** Every country with its suggestion priority; a change saves at once. */
export function CountriesTab({ onOpenImport }: { onOpenImport: () => void }) {
  const t = useTranslations('dashboard.locations.countries');
  const tPage = useTranslations('dashboard.locations');
  const locale = useLocale();
  const errorMessage = useApiErrorMessage();
  const { data, error, isLoading, refresh, mutate } = useAdminCountries();
  const update = useUpdateCountryPriority();
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState<ReadonlySet<number>>(new Set());

  // ~250 rows, so the canonical names are searched here rather than per request.
  const needle = search.trim().toLowerCase();
  const shown = needle
    ? data?.filter((country) =>
        [country.nameFa, country.nameEn, country.iso2].some((name) =>
          name?.toLowerCase().includes(needle),
        ),
      )
    : data;

  const setPriority = (id: number, searchPriority: SearchPriority) =>
    mutate(
      (list) =>
        list?.map((country) => (country.id === id ? { ...country, searchPriority } : country)),
      { revalidate: false },
    );
  const markSaving = (id: number, on: boolean) =>
    setSaving((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const change = async (country: AdminCountry, next: SearchPriority) => {
    const name = locationDisplayName(country, locale);
    markSaving(country.id, true);
    await setPriority(country.id, next);
    try {
      await update.submit({ id: country.id, searchPriority: next });
      toast.success(t('saved', { name }));
    } catch (failure) {
      await setPriority(country.id, country.searchPriority);
      toast.error(errorMessage(failure, t('saveError')));
    } finally {
      markSaving(country.id, false);
    }
  };

  return (
    <>
      <p className="text-sm leading-6 text-slate-600">{t('intro')}</p>
      <div className="flex shrink-0 overflow-hidden rounded-xl border border-line focus-within:ring-1 focus-within:ring-primary lg:max-w-md">
        <label htmlFor="country-search" className="sr-only">
          {t('search')}
        </label>
        <input
          id="country-search"
          type="search"
          maxLength={80}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('searchPlaceholder')}
          className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none"
        />
      </div>

      <div>
        {shown && (
          <p className="mb-3 text-sm text-slate-500" aria-live="polite">
            {t('results', { count: shown.length })}
          </p>
        )}
        <DataView
          data={shown}
          error={error}
          isLoading={isLoading}
          isEmpty={(loaded) => !loaded?.length}
          emptyMessage={t(needle ? 'filteredEmpty' : 'empty')}
          errorTitle={t('dataError.title')}
          errorMessage={t('dataError.message')}
          retryText={t('dataError.retry')}
          onRetry={refresh}
        >
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {shown?.map((country) => (
              <li
                key={country.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center lg:p-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-slate-900">
                      {country.nameFa ?? country.nameEn}
                    </h2>
                    {country.nameFa && (
                      <span dir="ltr" className="text-sm text-slate-700">
                        {country.nameEn}
                      </span>
                    )}
                    <PriorityBadge value={country.searchPriority} />
                  </div>
                  <p className="mt-1 text-[12px] text-slate-500">
                    {/* The count leads: a `·` beside a Persian digit reads as ۰. */}
                    {t('liveTours', { count: country.liveTours })}
                    <span aria-hidden="true"> · </span>
                    <span dir="ltr">{country.iso2}</span>
                  </p>
                </div>
                <PrioritySelect
                  className={SELECT}
                  aria-label={t('priorityLabel', {
                    name: locationDisplayName(country, locale),
                  })}
                  value={country.searchPriority}
                  disabled={saving.has(country.id)}
                  onChange={(next) => void change(country, next)}
                />
              </li>
            ))}
          </ul>
        </DataView>
        {data && !data.length && (
          <div className="mt-4 flex justify-center">
            <Button variant="outline" className="min-h-11" onClick={onOpenImport}>
              {tPage('openImport')}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
