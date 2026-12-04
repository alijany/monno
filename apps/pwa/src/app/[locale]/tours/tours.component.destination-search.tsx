'use client';

import {
  recordPlaceSearch,
  usePlaceSearch,
} from '@/libs/locations/locations.api';
import { LocationPlace } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Spinner } from '@/ui/atoms/ui.atoms.spinner';
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from '@headlessui/react';
import { IconMapPin, IconWorld, IconX } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * What the destination box currently means. `cityId` or `countryId` is set
 * only when the visitor picked a suggestion — typing alone leaves both
 * undefined, and a pick sets one, never both.
 */
export interface DestinationQuery {
  /** Exactly what is in the box, so the caller never has to guess. */
  text: string;
  cityId?: number;
  countryId?: number;
}

export const EMPTY_DESTINATION: DestinationQuery = { text: '' };

/** The latest debounced query and the list shown for it. */
interface SearchSession {
  query: string;
  results: LocationPlace[];
}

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
 * differently. A country matches every tour resolved inside it, whichever
 * city the agency named. Editing the text after picking drops back to text
 * search.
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

  const picked = value.cityId != null || value.countryId != null;

  // No point asking for suggestions once a place is already chosen.
  const { data: places, isLoading } = usePlaceSearch(
    picked ? undefined : suggestQuery || undefined,
    6,
  );

  // One search session per list shown (docs/engine/locations.md §Search
  // insights): it opens when the debounced query returns suggestions, an empty
  // list included, follows later queries, and ends with exactly one record.
  // Leaving the page with it open records nothing.
  const session = useRef<SearchSession | null>(null);
  useEffect(() => {
    if (picked || !suggestQuery || !places) return;
    session.current = { query: suggestQuery, results: places };
  }, [picked, suggestQuery, places]);

  const endSession = useCallback(
    (outcome: 'picked' | 'typed' | 'cleared', pickedIndex?: number) => {
      const open = session.current;
      if (!open) return;
      session.current = null;
      recordPlaceSearch({
        query: open.query,
        results: open.results.map(({ kind, id }) => ({ kind, id })),
        outcome,
        pickedIndex,
        locale,
      });
    },
    [locale],
  );

  // Focus leaving the whole box — input, clear button and list — with text
  // still in it ends the search as a text search. A native listener: Headless
  // UI's input blur handler calls preventDefault, which makes React skip the
  // handlers merged after it.
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const leave = (event: FocusEvent) => {
      if (box.contains(event.relatedTarget as Node | null)) return;
      if (inputRef.current?.value.trim()) endSession('typed');
    };
    box.addEventListener('focusout', leave);
    return () => box.removeEventListener('focusout', leave);
  }, [endSession]);

  const displayName = (place: LocationPlace) =>
    locationDisplayName(place, locale);

  const pick = (place: LocationPlace | null) => {
    if (!place) return;
    const index =
      session.current?.results.findIndex(
        (shown) => shown.kind === place.kind && shown.id === place.id,
      ) ?? -1;
    if (index >= 0) endSession('picked', index);
    else session.current = null;

    const text = displayName(place);
    onChange(
      place.kind === 'country'
        ? { text, countryId: place.id }
        : { text, cityId: place.id },
    );
  };

  const type = (text: string) => {
    if (!text.trim()) endSession('cleared');
    // Any edit invalidates a previous pick — the text no longer names it.
    onChange({ text });
  };

  const showSuggestions = !picked && !!suggestQuery;

  return (
    <Combobox value={null} onChange={pick}>
      <div ref={boxRef} className="relative w-full">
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
              // Keeps focus in the input, so clearing never reads as leaving
              // the box first (a clicked button takes no focus in Safari).
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                endSession('cleared');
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
            {places?.map((place) => {
              const Icon = place.kind === 'country' ? IconWorld : IconMapPin;
              return (
                <ComboboxOption
                  key={`${place.kind}:${place.id}`}
                  value={place}
                  className="flex cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-[13px] text-slate-700 data-[focus]:bg-primary-50 data-[focus]:text-brand-ink"
                >
                  <Icon
                    size={16}
                    stroke={1.8}
                    aria-hidden
                    className="shrink-0 text-slate-400"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {displayName(place)}
                  </span>
                  {/* A country reaches every city in it; say so, since the
                      two kinds can share a name. */}
                  {place.kind === 'country' && (
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {t('countrySuggestion')}
                    </span>
                  )}
                </ComboboxOption>
              );
            })}
          </ComboboxOptions>
        )}
      </div>
    </Combobox>
  );
}
