'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { useFormatter, useTranslations } from 'next-intl';
import { CrawlVolumeComparison, CrawlVolumePoint } from './crawler.types';

/** Signed whole numbers — `+۹` / `−۹`, never a bare `9` for a change. */
const SIGNED = { maximumFractionDigits: 0, signDisplay: 'exceptZero' } as const;

/**
 * How the tour count moved between the last two completed runs.
 *
 * The rule this component exists to enforce: a decrease is only styled as a
 * decrease when both runs saw the whole site. A run that stopped early found
 * fewer tours because it looked at fewer pages, so presenting that as a loss
 * would send an operator after an agency that never lost anything. When either
 * endpoint is unproven the numbers are still shown — with the comparison marked
 * incomplete and styled neutrally.
 */
export function VolumeChange({
  volume,
  className,
}: {
  volume: CrawlVolumeComparison;
  className?: string;
}) {
  const t = useTranslations('dashboard.crawler.monitor.volume');
  const format = useFormatter();

  if (volume.direction === 'none') {
    return (
      <span className={cn('text-[12px] text-slate-400', className)}>
        {t('noComparison')}
      </span>
    );
  }

  const delta = volume.delta ?? 0;
  const tone = !volume.reliable
    ? 'text-slate-500'
    : delta > 0
      ? 'text-emerald-700'
      : delta < 0
        ? 'text-amber-700'
        : 'text-slate-500';

  return (
    <span className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <span className={cn('text-[12px] font-medium', tone)}>
        {t('change', {
          delta: format.number(delta, SIGNED),
          previous: format.number(volume.previous ?? 0, 'integer'),
        })}
      </span>
      {!volume.reliable && (
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
          {t('incomplete')}
        </span>
      )}
    </span>
  );
}

/**
 * Ten completed runs as bars, with every value also printed.
 *
 * Deliberately not a chart library: the shape is the *secondary* reading here.
 * Bar height is decoration over a list that already states each run's date,
 * its count and whether it covered the whole site — so an operator who cannot
 * see the bars, or is reading it at 390px, loses nothing.
 */
export function VolumeTrend({ points }: { points: CrawlVolumePoint[] }) {
  const t = useTranslations('dashboard.crawler.monitor.trend');
  const format = useFormatter();

  if (!points.length) {
    return (
      <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-slate-500">
        {t('empty')}
      </p>
    );
  }

  const max = Math.max(...points.map((point) => point.found), 1);

  return (
    <div>
      <ul className="flex items-end gap-2 overflow-x-auto pb-1">
        {points.map((point) => {
          const label = t(point.complete ? 'point' : 'pointIncomplete', {
            found: format.number(point.found, 'integer'),
            date: format.dateTime(new Date(point.at), 'short'),
          });
          return (
            <li
              key={point.jobId}
              className="flex w-14 max-w-24 flex-1 flex-col items-center gap-1"
            >
              <span className="text-[11px] font-medium text-slate-700">
                {format.number(point.found, 'integer')}
              </span>
              {/* Decorative: the number above and the caption below carry the
                  same facts, so the bar never becomes the only source. */}
              <span
                aria-hidden
                className="flex h-16 w-full items-end rounded-md bg-slate-50"
              >
                <span
                  className={cn(
                    'w-full rounded-md',
                    point.complete
                      ? 'bg-primary-200'
                      : 'border border-dashed border-amber-300 bg-amber-50',
                  )}
                  style={{
                    height: `${Math.max(6, (point.found / max) * 100)}%`,
                  }}
                />
              </span>
              <span className="sr-only">{label}</span>
              <span
                aria-hidden
                className="text-center text-[11px] leading-4 text-slate-400"
              >
                {format.dateTime(new Date(point.at), 'short')}
                {!point.complete && (
                  <span className="block text-amber-700">{t('partial')}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {points.some((point) => !point.complete) && (
        <p className="mt-2 text-[12px] leading-5 text-slate-500">
          {t('partialHint')}
        </p>
      )}
    </div>
  );
}
