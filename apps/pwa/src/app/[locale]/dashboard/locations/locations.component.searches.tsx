'use client';

import { locationDisplayName } from '@/libs/locations/locations.util';
import { DataView } from '@/ui/molecules';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useSearchReport } from './locations.api';
import { SearchReport, SearchReportQuery } from './locations.types';

const LIST = 'divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white';

/**
 * What travelers typed in the destination box and what they picked, over a
 * fixed window (docs/engine/locations.md §Search insights). Read-only.
 */
export function SearchesTab() {
  const t = useTranslations('dashboard.locations.searches');
  const { data, error, isLoading, refresh } = useSearchReport();

  return (
    <DataView
      data={data}
      error={error}
      isLoading={isLoading}
      isEmpty={(loaded) => !loaded?.totals.searches}
      emptyMessage={data ? t('empty', { days: data.days }) : undefined}
      errorTitle={t('dataError.title')}
      errorMessage={t('dataError.message')}
      retryText={t('dataError.retry')}
      onRetry={refresh}
    >
      {data && <Report report={data} />}
    </DataView>
  );
}

function Report({ report }: { report: SearchReport }) {
  const t = useTranslations('dashboard.locations.searches');
  const format = useFormatter();
  const { totals } = report;
  const share = (count: number) =>
    format.number(count / totals.searches, { style: 'percent', maximumFractionDigits: 0 });

  const tiles = [
    { id: 'searches', value: format.number(totals.searches, 'integer') },
    { id: 'pickRate', value: share(totals.picked) },
    { id: 'typed', value: share(totals.typed) },
    { id: 'cleared', value: share(totals.cleared) },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm leading-6 text-slate-600">{t('intro', { days: report.days })}</p>

      <dl aria-label={t('totals.label')} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.id} className="rounded-2xl border border-line bg-white p-4">
            <dt className="text-[12px] text-slate-500">{t(`totals.${tile.id}`)}</dt>
            <dd className="mt-1 text-xl font-bold text-slate-900">{tile.value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="searches-top" className="flex flex-col gap-3">
        <h2 id="searches-top" className="text-[15px] font-bold text-slate-900">
          {t('top.title')}
        </h2>
        <ul className={LIST}>
          {report.topQueries.map((row) => (
            <QueryRow key={row.query} row={row} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="searches-empty" className="flex flex-col gap-3">
        <div>
          <h2 id="searches-empty" className="text-[15px] font-bold text-slate-900">
            {t('noResults.title')}
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{t('noResults.hint')}</p>
        </div>
        {report.emptyQueries.length ? (
          <ul className={LIST}>
            {report.emptyQueries.map((row) => (
              <li key={row.query} className="flex items-center gap-3 p-4 lg:p-5">
                <span dir="auto" className="min-w-0 flex-1 truncate font-semibold text-slate-900">
                  {row.query}
                </span>
                <span className="shrink-0 text-[12px] text-slate-500">
                  {t('top.searches', { count: row.searches })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
            {t('noResults.empty')}
          </p>
        )}
      </section>
    </div>
  );
}

function QueryRow({ row }: { row: SearchReportQuery }) {
  const t = useTranslations('dashboard.locations.searches.top');
  const format = useFormatter();
  const locale = useLocale();

  const topPick = row.topPick
    ? row.topPick.removed
      ? t('removed')
      : locationDisplayName({ nameEn: row.topPick.nameEn ?? '', nameFa: row.topPick.nameFa }, locale)
    : null;

  return (
    <li className="flex flex-col gap-1 p-4 lg:p-5">
      <span dir="auto" className="truncate font-semibold text-slate-900">
        {row.query}
      </span>
      {/* Each `·` sits between words: beside a Persian digit it reads as ۰. */}
      <p className="text-[12px] text-slate-500">
        {t('searches', { count: row.searches })}
        <span aria-hidden="true"> · </span>
        {t('pickRate', {
          rate: format.number(row.picked / row.searches, {
            style: 'percent',
            maximumFractionDigits: 0,
          }),
        })}
        {row.averagePosition != null && (
          <>
            <span aria-hidden="true"> · </span>
            {t('position', {
              position: format.number(row.averagePosition, { maximumFractionDigits: 1 }),
            })}
          </>
        )}
      </p>
      <p className="text-[13px] text-slate-700">
        {topPick ? t('topPick', { name: topPick }) : t('noPick')}
      </p>
    </li>
  );
}
