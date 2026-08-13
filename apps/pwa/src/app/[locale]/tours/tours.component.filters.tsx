'use client';

import { cn } from '@/libs/style/style.util.helpers';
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

export function TourFilters({
  destination,
  onDestinationChange,
  window,
  onWindowChange,
  resultCount,
}: {
  destination: DestinationQuery;
  onDestinationChange: (value: DestinationQuery) => void;
  window: DepartureWindow;
  onWindowChange: (value: DepartureWindow) => void;
  resultCount?: number;
}) {
  const t = useTranslations('tours.browse');

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {/* One control for "where": type to search the source text, or pick a
            suggestion to match the resolved place. See DestinationSearch. */}
        <div className="flex-1">
          <DestinationSearch
            value={destination}
            onChange={onDestinationChange}
          />
        </div>

        <div
          role="group"
          aria-label={t('departureAria')}
          className="flex items-center gap-1 rounded-xl bg-slate-100/80 p-1"
        >
          {departureWindows.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onWindowChange(option)}
              aria-pressed={window === option}
              className={cn(
                'flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-medium transition',
                window === option
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              {t(`departure.${option}`)}
            </button>
          ))}
        </div>
      </div>

      {resultCount != null && (
        <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
          {resultCount > 0
            ? t('resultCount', { count: resultCount })
            : t('noResults')}
        </p>
      )}
    </div>
  );
}
