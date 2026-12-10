'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { useCitySearch } from '@/libs/locations/locations.api';
import { LocationCity } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Spinner } from '@/ui/atoms/ui.atoms.spinner';
import {
  Combobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from '@headlessui/react';
import { IconSelector } from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

interface CitySelectProps {
  value: LocationCity | null;
  onChange: (city: LocationCity | null) => void;
  /** Scope the search to one country/province (e.g. after a country picker). */
  countryId?: number;
  provinceId?: number;
  /** Ties a caller's own `<label htmlFor>` to the input this renders. */
  inputId?: string;
  placeholder?: string;
  variant?: 'primary' | 'secondary' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  className?: string;
  error?: string;
}

/**
 * Searchable city picker over `/locations/cities` (docs/engine/e9-locations.md).
 * No combobox/autocomplete primitive existed in the repo before this — built
 * on Headless UI's `Combobox` (already a dependency via `ui.dropdown.tsx`),
 * mirroring that component's prop shape (`value`/`onChange`/`variant`/`size`/
 * `error`) for drop-in consistency with the rest of `ui/atoms`.
 */
export function CitySelect({
  value,
  onChange,
  countryId,
  provinceId,
  inputId,
  placeholder,
  variant = 'outline',
  size = 'md',
  disabled = false,
  className,
  error,
}: CitySelectProps) {
  const locale = useLocale();
  const t = useTranslations('common.citySearch');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Typing shouldn't fire a request per keystroke (same 350ms as tours/page.tsx).
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: cities, isLoading } = useCitySearch({
    q: debouncedQuery || undefined,
    countryId,
    provinceId,
  });

  const format = useFormatter();
  const displayName = (city: LocationCity) => locationDisplayName(city, locale);
  /** "Khuzestan, Iran" — what tells two cities of the same name apart. */
  const context = (city: LocationCity) => {
    const parts = [city.province, city.country].flatMap((place) =>
      place ? [locationDisplayName(place, locale)] : [],
    );
    return parts.length ? format.list(parts, { type: 'unit', style: 'short' }) : undefined;
  };

  return (
    <div className={cn('w-full', className)}>
      <Combobox value={value} onChange={onChange} disabled={disabled}>
        <div className="relative w-full">
          <div
            className={cn(
              'flex items-center rounded-xl border transition-colors',
              {
                'border-slate-200 focus-within:border-slate-500 focus-within:ring-1 focus-within:ring-slate-500':
                  variant === 'outline',
                'border-rose-500 bg-rose-50': error,
                'px-3 py-1.5': size === 'sm',
                'px-4 py-2': size === 'md',
                'px-5 py-2.5': size === 'lg',
                'opacity-50 cursor-not-allowed': disabled,
              },
            )}
          >
            <ComboboxInput
              id={inputId}
              className="w-full bg-transparent text-sm text-slate-700 outline-none disabled:cursor-not-allowed"
              displayValue={(city: LocationCity | null) =>
                city ? displayName(city) : ''
              }
              placeholder={placeholder ?? t('placeholder')}
              onChange={(event) => setQuery(event.target.value)}
            />
            {isLoading ? (
              <Spinner size="sm" />
            ) : (
              <ComboboxButton>
                <IconSelector className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </ComboboxButton>
            )}
          </div>
          <ComboboxOptions className="absolute z-10 mt-2 max-h-64 w-full overflow-auto rounded-md bg-white py-1 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none empty:hidden">
            {!isLoading && debouncedQuery && cities?.length === 0 && (
              <div className="px-4 py-2 text-sm text-slate-500">
                {t('noResults')}
              </div>
            )}
            {cities?.map((city) => (
              <ComboboxOption
                key={city.id}
                value={city}
                className="cursor-pointer px-4 py-2 text-sm text-slate-700 data-[focus]:bg-slate-100 data-[focus]:text-slate-900"
              >
                <span className="block font-medium">{displayName(city)}</span>
                {context(city) && (
                  <span className="block text-xs text-slate-500">
                    {context(city)}
                  </span>
                )}
              </ComboboxOption>
            ))}
          </ComboboxOptions>
        </div>
      </Combobox>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
