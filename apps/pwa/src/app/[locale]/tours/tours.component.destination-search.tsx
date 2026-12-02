'use client';

import { useCitySearch } from '@/libs/locations/locations.api';
import { LocationCity } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Spinner } from '@/ui/atoms/ui.atoms.spinner';
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from '@headlessui/react';
import { IconX } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

/**
 * What the destination box currently means. `cityId` is set only when the
 * visitor picked a suggestion — typing alone leaves it undefined.
 */
export interface DestinationQuery {
  /** Exactly what is in the box, so the caller never has to guess. */
  text: string;
  cityId?: number;
}

export const EMPTY_DESTINATION: DestinationQuery = { text: '' };

/**
 * One box for "where" — typed text *and* structured place in the same control.
 *
 * An earlier version put a city picker beside the search field. That was worse
 * than either alone: the API ANDs its filters, so a visitor who used both got
 * an empty result set, and two inputs that silently cancel each other is not
 * something a UI should ask anyone to reason about.
 *
 * So: typing searches the source text live (which is what keeps tours whose
 * destination never resolved findable), and picking a suggestion upgrades the
 * search to the resolved place — matching tours whose agency wrote the name
 * differently. Editing the text after picking drops back to text search.
 */
export function DestinationSearch({
  value,
  onChange,
}: {
  value: DestinationQuery;
  onChange: (value: DestinationQuery) => void;
}) {
  const locale = useLocale();
  const t = useTranslations('tours.browse');
  const [suggestQuery, setSuggestQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Suggestions get their own debounce; the caller debounces the text filter.
  useEffect(() => {
    const timer = setTimeout(() => setSuggestQuery(value.text.trim()), 350);
    return () => clearTimeout(timer);
  }, [value.text]);

  // No point asking for suggestions once a place is already chosen.
  const { data: cities, isLoading } = useCitySearch({
    q: value.cityId ? undefined : suggestQuery || undefined,
    limit: 6,
  });

  const displayName = (city: LocationCity) => locationDisplayName(city, locale);

  const pick = (city: LocationCity | null) => {
    if (!city) return;
    onChange({ text: displayName(city), cityId: city.id });
  };

  const type = (text: string) => {
    // Any edit invalidates a previous pick — the text no longer names it.
    onChange({ text });
  };

  const showSuggestions = !value.cityId && !!suggestQuery;

  return (
    <Combobox value={null} onChange={pick}>
      <div className="relative w-full">
        <ComboboxInput
          // Fully controlled by `value.text`, which already holds whatever
          // should be shown — typed or filled in from a pick. `displayValue`
          // is deliberately unused: it would be a second mechanism driving the
          // same text, and the two can disagree mid-edit.
          value={value.text}
          onChange={(event) => type(event.target.value)}
          placeholder={t('destinationPlaceholder')}
          aria-label={t('destinationAria')}
          // Frameless: it sits inside the homepage search pill, which owns
          // the border, focus ring and search icon.
          ref={inputRef}
          className="w-full text-ellipsis bg-transparent py-0.5 pe-10 text-[14px] font-medium text-brand-ink outline-none placeholder:font-normal placeholder:text-slate-400"
        />

        <div className="absolute inset-y-0 end-0 my-auto flex items-center gap-1.5">
          {isLoading && showSuggestions && <Spinner size="sm" />}
          {value.text && (
            <button
              type="button"
              onClick={() => {
                onChange(EMPTY_DESTINATION);
                // Clearing is usually followed by typing something else.
                inputRef.current?.focus();
              }}
              aria-label={t('clearDestination')}
              className="flex size-7 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors duration-200 hover:bg-slate-200 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95"
            >
              <IconX size={15} stroke={2.4} aria-hidden />
            </button>
          )}
        </div>

        {showSuggestions && (
          <ComboboxOptions className="absolute -start-6 top-full z-20 mt-5 max-h-72 w-[calc(100%+3rem)] min-w-72 overflow-auto rounded-3xl border border-line bg-white p-2 shadow-lift focus:outline-none empty:hidden">
            {cities?.map((city) => (
              <ComboboxOption
                key={city.id}
                value={city}
                className="cursor-pointer rounded-2xl px-3 py-2.5 text-[13px] text-slate-700 data-[focus]:bg-primary-50 data-[focus]:text-brand-ink"
              >
                {displayName(city)}
              </ComboboxOption>
            ))}
          </ComboboxOptions>
        )}
      </div>
    </Combobox>
  );
}
