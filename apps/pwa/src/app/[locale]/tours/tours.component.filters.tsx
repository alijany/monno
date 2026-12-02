'use client';

import { cn } from '@/libs/style/style.util.helpers';
import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from '@headlessui/react';
import {
  IconCalendar,
  IconCalendarMonth,
  IconCalendarWeek,
  IconCheck,
  IconChevronDown,
  IconSearch,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import {
  DestinationQuery,
  DestinationSearch,
} from './tours.component.destination-search';

/**
 * Browse controls. Deliberately two: where, and roughly when.
 *
 * Search, compare and ranking belong to the parked B2C index (E8) — a wall of
 * filters over a few dozen tours would look like an empty warehouse, so the
 * bar stays as small as the catalogue is.
 */

export type DepartureWindow = 'any' | 'month' | 'quarter';

export const departureWindows: DepartureWindow[] = ['any', 'month', 'quarter'];

/**
 * Only an upper bound is applied: the endpoint already hides departed tours,
 * and leaving the lower bound open keeps "leaving next week" in the results.
 */
export function departureWindowToFilter(window: DepartureWindow): {
  departureTo?: string;
} {
  if (window === 'any') return {};
  const days = window === 'month' ? 30 : 90;
  const until = new Date();
  until.setDate(until.getDate() + days);
  return { departureTo: until.toISOString() };
}

const windowIcons = {
  any: IconCalendar,
  month: IconCalendarWeek,
  quarter: IconCalendarMonth,
} satisfies Record<DepartureWindow, unknown>;

/**
 * Airbnb's search bar in the brand's pill style: a "where" segment, a "when"
 * segment (chips beneath the bar on small screens), and a round search button.
 *
 * Results update as the visitor types or picks, so the button does not submit
 * anything — it takes the visitor to the results the bar already produced.
 */
export function TourFilters({
  destination,
  onDestinationChange,
  window,
  onWindowChange,
  onShowResults,
}: {
  destination: DestinationQuery;
  onDestinationChange: (value: DestinationQuery) => void;
  window: DepartureWindow;
  onWindowChange: (value: DepartureWindow) => void;
  onShowResults: () => void;
}) {
  const t = useTranslations('tours.browse');

  return (
    <div>
      {/* One control for "where": type to search the source text, or pick a
          suggestion to match the resolved place. See DestinationSearch. */}
      <div className="flex items-center gap-3 rounded-full border border-line bg-white py-2 pe-2 ps-6 shadow-[0_10px_30px_-14px_rgb(32_28_29/0.28)] transition-shadow duration-200 focus-within:border-slate-300 focus-within:shadow-[0_14px_36px_-14px_rgb(32_28_29/0.36)]">
        <div className="min-w-0 flex-1">
          <span
            aria-hidden
            className="block text-[11px] font-bold leading-4 text-brand-ink"
          >
            {t('whereLabel')}
          </span>
          <DestinationSearch
            value={destination}
            onChange={onDestinationChange}
          />
        </div>

        {/* From md up, "when" is a segment of the bar itself (Airbnb): a
            dropdown that shows the current choice, keeping the band one row. */}
        <span aria-hidden className="hidden h-9 w-px shrink-0 bg-line md:block" />
        <div className="hidden shrink-0 md:block">
          <WindowSelect value={window} onChange={onWindowChange} />
        </div>

        <button
          type="button"
          onClick={onShowResults}
          aria-label={t('searchSubmit')}
          className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-3.5 text-[14px] font-bold text-primary-ink transition-colors duration-200 hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 lg:px-5"
        >
          <IconSearch size={20} stroke={2.4} aria-hidden />
          <span className="hidden lg:inline">{t('searchSubmit')}</span>
        </button>
      </div>

      {/* Below md the bar is too narrow for a second segment: chips instead. */}
      <div className="md:hidden">
        <WindowChips value={window} onChange={onWindowChange} />
      </div>
    </div>
  );
}

function WindowSelect({
  value,
  onChange,
}: {
  value: DepartureWindow;
  onChange: (value: DepartureWindow) => void;
}) {
  const t = useTranslations('tours.browse');
  const filtered = value !== 'any';

  return (
    <Listbox value={value} onChange={onChange}>
      <ListboxButton className="group flex w-44 flex-col items-start rounded-full px-4 py-1 text-start transition-colors duration-200 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary data-[open]:bg-canvas">
        <span className="text-[11px] font-bold leading-4 text-brand-ink">
          {t('departureAria')}
        </span>
        <span
          className={cn(
            'flex w-full items-center justify-between gap-1 text-[14px]',
            filtered ? 'font-bold text-primary-700' : 'text-slate-500',
          )}
        >
          {t(`departure.${value}`)}
          <IconChevronDown
            size={15}
            stroke={2.2}
            aria-hidden
            className="shrink-0 text-slate-400 transition-transform duration-200 group-data-[open]:rotate-180"
          />
        </span>
      </ListboxButton>

      <ListboxOptions
        anchor={{ to: 'bottom', gap: 18 }}
        className="z-30 w-60 rounded-3xl border border-line bg-white p-2 shadow-lift focus:outline-none"
      >
        {departureWindows.map((option) => {
          const Icon = windowIcons[option];
          return (
            <ListboxOption
              key={option}
              value={option}
              className="group flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-[14px] text-slate-700 data-[focus]:bg-canvas data-[selected]:font-bold data-[selected]:text-brand-ink"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-canvas text-slate-600 group-data-[selected]:bg-primary group-data-[selected]:text-primary-ink">
                <Icon size={16} stroke={2} aria-hidden />
              </span>
              {t(`departure.${option}`)}
              <IconCheck
                size={16}
                stroke={2.6}
                aria-hidden
                className="invisible ms-auto text-primary-700 group-data-[selected]:visible"
              />
            </ListboxOption>
          );
        })}
      </ListboxOptions>
    </Listbox>
  );
}

/** Below md: the same choice as a row of chips under the bar. */
function WindowChips({
  value,
  onChange,
}: {
  value: DepartureWindow;
  onChange: (value: DepartureWindow) => void;
}) {
  const t = useTranslations('tours.browse');

  return (
    <div
      role="group"
      aria-label={t('departureAria')}
      // A horizontal scroller clips vertically too, so it is padded enough
      // for the chips' shadow and focus ring and pulled back by as much.
      className="-mx-4 mt-1.5 flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none]"
    >
      {departureWindows.map((option) => {
        const Icon = windowIcons[option];
        const active = value === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={active}
            className={cn(
              'flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              active
                ? 'bg-primary text-primary-ink shadow-sm'
                : 'bg-white text-slate-700 shadow-[0_1px_3px_rgb(32_28_29/0.08)] ring-1 ring-line hover:bg-canvas hover:text-brand-ink',
            )}
          >
            <Icon size={16} stroke={2} aria-hidden />
            {t(`departure.${option}`)}
          </button>
        );
      })}
    </div>
  );
}
