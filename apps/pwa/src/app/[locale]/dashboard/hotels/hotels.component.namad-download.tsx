'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconChevronLeft, IconDownload } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  retryNamadDownload,
  startNamadDownload,
  useNamadDownloads,
  useNamadDownloadRuns,
  useNamadLocalities,
  useNamadRegions,
} from './hotels.api';
import type { NamadDownload, NamadRun } from './hotels.namad.types';

const selectClass =
  'min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:bg-canvas disabled:text-slate-500';

const STATUS_TONES = {
  running: 'bg-sky-50 text-sky-800 ring-sky-200',
  completed: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  failed: 'bg-rose-50 text-rose-800 ring-rose-200',
};

export function NamadDownloadPanel({
  openRun,
  selectedRun,
}: {
  openRun: (id: number, reviewOnly?: boolean) => void;
  selectedRun?: NamadRun;
}) {
  const t = useTranslations('dashboard.hotels.namad');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const [region, setRegion] = useState('');
  const [locality, setLocality] = useState('');
  const [downloadId, setDownload] = useState<number>();
  const [before, setBefore] = useState<number>();
  const [submitting, setSubmitting] = useState(false);
  const regions = useNamadRegions();
  const localities = useNamadLocalities(region);
  const history = useNamadDownloads();
  const active = history.data?.find(({ status }) => status === 'running');
  const locked = submitting || !!active;
  const selected =
    history.data?.find(({ id }) => id === downloadId) ?? history.data?.[0];
  const batches = useNamadDownloadRuns(
    selected?.id,
    before,
    selected?.status === 'running',
  );
  const { mutate: refreshBatches } = batches;
  const status = selected?.status;
  useEffect(() => {
    if (status && status !== 'running') void refreshBatches();
  }, [status, refreshBatches]);

  const submit = async (start: () => Promise<NamadDownload>) => {
    setSubmitting(true);
    try {
      const current = await start();
      setDownload(current.id);
      setBefore(undefined);
      await history.mutate();
    } catch (error) {
      toast.error(errorMessage(error, t('actionError')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section
        aria-labelledby="namad-title"
        className="space-y-5 rounded-2xl border border-line bg-white p-4 lg:p-5"
      >
        <header className="space-y-2">
          <Link
            href="/dashboard/hotels"
            className="inline-flex items-center gap-1 rounded text-sm font-medium text-slate-600 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconChevronLeft className="size-4 ltr:rotate-180" aria-hidden />
            {t('back')}
          </Link>
          <h1
            id="namad-title"
            className="text-xl font-bold text-slate-900 lg:text-2xl"
          >
            {t('title')}
          </h1>
          <p className="text-sm leading-6 text-slate-600">
            {t('downloadHint')}
          </p>
        </header>
        <form
          className="space-y-4 border-t border-line pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(() =>
              startNamadDownload({
                regionId: region || undefined,
                localityId: locality || undefined,
              }),
            );
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {t('scopeHeading')}
            </h2>
            {region && (
              <Button
                size="sm"
                variant="ghost"
                type="button"
                disabled={locked}
                onClick={() => {
                  setRegion('');
                  setLocality('');
                }}
              >
                {t('clearScope')}
              </Button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 text-sm font-medium">
              <label htmlFor="namad-region">{t('regionFilter')}</label>
              <select
                id="namad-region"
                className={selectClass}
                value={region}
                disabled={locked}
                onChange={(event) => {
                  setRegion(event.target.value);
                  setLocality('');
                }}
              >
                <option value="">{t('allRegions')}</option>
                {regions.data?.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1 text-sm font-medium">
              <label htmlFor="namad-locality">{t('localityFilter')}</label>
              <select
                id="namad-locality"
                className={selectClass}
                value={locality}
                disabled={!region || locked || localities.isLoading}
                onChange={(event) => setLocality(event.target.value)}
              >
                <option value="">
                  {t(
                    !region
                      ? 'chooseRegionFirst'
                      : localities.isLoading
                      ? 'loadingLocalities'
                      : 'allLocalities',
                  )}
                </option>
                {localities.data?.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {regions.error && (
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={regions.refresh}
            >
              {t('retryRegions')}
            </Button>
          )}
          {localities.error && (
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={localities.refresh}
            >
              {t('retryLocalities')}
            </Button>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              className="min-h-11 w-full gap-2 sm:w-auto"
              type="submit"
              disabled={locked}
            >
              <IconDownload className="size-4" aria-hidden />
              {locked
                ? t('downloadStatus.running')
                : t(region ? 'startDownload' : 'startAll')}
            </Button>
            {!locked && !region && (
              <p className="text-xs leading-5 text-slate-600">
                {t('allRegionsHint')}
              </p>
            )}
          </div>
        </form>
      </section>

      <section
        aria-labelledby="namad-history-heading"
        className="space-y-4 rounded-2xl border border-line bg-white p-4 lg:p-5"
      >
        <h2 id="namad-history-heading" className="font-bold text-slate-900">
          {t('history')}
        </h2>
        <DataView
          className="space-y-3"
          data={history.data}
          error={history.error}
          isLoading={history.isLoading}
          onRetry={history.refresh}
          isEmpty={(jobs) => !jobs?.length}
          emptyMessage={t('noRuns')}
          variant="inline"
        >
          {selected && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="w-full max-w-sm space-y-1 text-sm font-medium">
                  <label htmlFor="namad-download-history">
                    {t('selectedDownload')}
                  </label>
                  <select
                    id="namad-download-history"
                    className={selectClass}
                    value={selected.id}
                    onChange={(event) => {
                      setDownload(Number(event.target.value));
                      setBefore(undefined);
                    }}
                  >
                    {history.data?.map((job) => (
                      <option key={job.id} value={job.id}>
                        {t('downloadRun', {
                          id: job.id,
                          date: format.dateTime(
                            new Date(job.createdAt),
                            'short',
                          ),
                        })}
                      </option>
                    ))}
                  </select>
                </div>
                <span
                  className={`mb-2 inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                    STATUS_TONES[selected.status]
                  }`}
                  role="status"
                >
                  {selected.status === 'running' && (
                    <span
                      className="size-1.5 rounded-full bg-sky-600"
                      aria-hidden
                    />
                  )}
                  {t(`downloadStatus.${selected.status}`)}
                </span>
              </div>
              <dl className="grid grid-cols-2 divide-x divide-line rounded-xl border border-line bg-canvas text-sm rtl:divide-x-reverse">
                <div className="px-3 py-2.5">
                  <dt className="text-xs text-slate-600">
                    {t('checkedLabel')}
                  </dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                    {format.number(selected.checked)}
                  </dd>
                </div>
                <div className="px-3 py-2.5">
                  <dt className="text-xs text-slate-600">{t('foundLabel')}</dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                    {format.number(selected.found)}
                  </dd>
                </div>
              </dl>
              {selected.status === 'failed' && (
                <div className="space-y-2">
                  <p className="text-sm text-red-700" role="alert">
                    {selected.failedScopes.length
                      ? t('failedLocalities', {
                          localities: format.list(selected.failedScopes),
                        })
                      : t('downloadError')}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={submitting || !!active}
                    onClick={() =>
                      void submit(() => retryNamadDownload(selected.id))
                    }
                  >
                    {t('retryDownload')}
                  </Button>
                </div>
              )}
              <DataView
                data={batches.data}
                error={batches.error}
                isLoading={batches.isLoading}
                onRetry={batches.refresh}
                isEmpty={(page) => !page?.items.length}
                emptyMessage={
                  selected.status === 'running'
                    ? t('downloadStatus.running')
                    : t('noRows')
                }
                variant="inline"
              >
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {batches.data?.items.map((batch) => {
                    const item =
                      selectedRun?.id === batch.id ? selectedRun : batch;
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                      >
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-slate-900">
                            <bdi>{item.child.label}</bdi>
                          </p>
                          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                            {item.status !== 'applied' && (
                              <span>{t(`status.${item.status}`)}</span>
                            )}
                            <span>
                              {t('processed', { count: item.counts.processed })}
                            </span>
                            {!!item.counts.invalid && (
                              <span className="text-rose-800">
                                {t('invalidCount', {
                                  count: item.counts.invalid,
                                })}
                              </span>
                            )}
                          </p>
                        </div>
                        <Button
                          className="gap-1"
                          size="sm"
                          variant={
                            item.counts.pending ? 'secondary' : 'outline'
                          }
                          onClick={() =>
                            openRun(item.id, item.counts.pending > 0)
                          }
                        >
                          {item.counts.pending
                            ? t('reviewCount', { count: item.counts.pending })
                            : t('viewRows')}
                          <IconChevronLeft
                            className="size-4 ltr:rotate-180"
                            aria-hidden
                          />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </DataView>
              <div className="flex flex-wrap gap-2">
                {before && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setBefore(undefined)}
                  >
                    {t('latestBatches')}
                  </Button>
                )}
                {batches.data?.next && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setBefore(batches.data?.next)}
                  >
                    {t('olderBatches')}
                  </Button>
                )}
              </div>
            </>
          )}
        </DataView>
      </section>
    </>
  );
}
