'use client';

import { cn } from '@/libs/style/style.util.helpers';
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

export const departureWindows: {
  value: DepartureWindow;
  label: string;
}[] = [
  { value: 'any', label: 'هر زمان' },
  { value: 'month', label: 'یک ماه آینده' },
  { value: 'quarter', label: 'سه ماه آینده' },
];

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
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.5)] backdrop-blur-xl sm:p-4">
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
          aria-label="زمان حرکت"
          className="flex items-center gap-1 rounded-xl bg-slate-100/80 p-1"
        >
          {departureWindows.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onWindowChange(option.value)}
              aria-pressed={window === option.value}
              className={cn(
                'flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-medium transition',
                window === option.value
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {resultCount != null && (
        <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
          {resultCount > 0
            ? `${resultCount.toLocaleString('fa-IR')} تور فعال`
            : 'توری با این فیلترها پیدا نشد'}
        </p>
      )}
    </div>
  );
}
