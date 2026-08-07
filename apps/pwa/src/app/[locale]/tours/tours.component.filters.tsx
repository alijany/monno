'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { IconSearch, IconX } from '@tabler/icons-react';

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
  destination: string;
  onDestinationChange: (value: string) => void;
  window: DepartureWindow;
  onWindowChange: (value: DepartureWindow) => void;
  resultCount?: number;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.5)] backdrop-blur-xl sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <IconSearch
            size={17}
            stroke={1.75}
            className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400"
          />
          <input
            type="search"
            value={destination}
            onChange={(event) => onDestinationChange(event.target.value)}
            placeholder="مقصد را جستجو کنید — مثلاً استانبول"
            aria-label="جستجوی مقصد"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 ps-9 pe-9 text-[13px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary/60 focus:ring-1 focus:ring-primary/30"
          />
          {destination && (
            <button
              type="button"
              onClick={() => onDestinationChange('')}
              aria-label="پاک کردن جستجو"
              className="absolute inset-y-0 end-2 my-auto flex size-6 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <IconX size={14} />
            </button>
          )}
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
