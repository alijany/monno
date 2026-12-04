'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconChevronDown } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
  changeNamadRun,
  reviewNamadRow,
  useNamadHistory,
  useNamadRun,
} from './hotels.api';
import { NamadDownloadPanel } from './hotels.component.namad-download';
import {
  NamadRowDetails,
  NamadRowReview,
} from './hotels.component.namad-review';
import type {
  NamadCategory,
  NamadCounts,
  NamadPreview,
  NamadReview,
  NamadRun,
} from './hotels.namad.types';

const TONES: Record<NamadCategory, string> = {
  new: 'bg-emerald-50 text-emerald-800',
  updated: 'bg-sky-50 text-sky-800',
  unchanged: 'bg-slate-100 text-slate-700',
  pending: 'bg-amber-50 text-amber-900',
  invalid: 'bg-rose-50 text-rose-800',
};

export function NamadImportPanel() {
  const t = useTranslations('dashboard.hotels.namad');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const history = useNamadHistory();
  const [selectedId, selectRun] = useState<number>();
  const [reviewOnly, setReviewOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = useNamadRun(selectedId);
  const selectedRun = useRef<HTMLElement>(null);
  const at = (value: string) => format.dateTime(new Date(value), 'short');

  const openRun = (id: number, pending = false) => {
    selectRun(id);
    setReviewOnly(pending);
    requestAnimationFrame(() => {
      selectedRun.current?.focus({ preventScroll: true });
      selectedRun.current?.scrollIntoView({ block: 'start' });
    });
  };

  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(errorMessage(error, t('actionError')));
      if (selectedId) void run.refresh();
    } finally {
      setBusy(false);
    }
  };

  const change = (action: 'confirm' | 'cancel' | 'retry') =>
    act(async () => {
      await changeNamadRun(selectedId!, action);
      await Promise.all([run.mutate(), history.mutate()]);
    });

  return (
    <div className="flex grow flex-col gap-4 overflow-auto">
      <NamadDownloadPanel openRun={openRun} selectedRun={run.data} />

      {selectedId && (
        <section
          ref={selectedRun}
          tabIndex={-1}
          className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5"
        >
          <DataView
            className="space-y-3"
            data={run.data}
            error={run.error}
            isLoading={run.isLoading}
            onRetry={run.refresh}
          >
            {run.data && (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-bold text-slate-900">
                    <bdi>{run.data.child.label}</bdi>
                  </h2>
                  <span className="text-xs text-slate-600">
                    {t('run', { id: run.data.id })}
                  </span>
                </div>
                <SnapshotHeading preview={run.data} />
                {run.data.failure && (
                  <p role="alert" className="text-sm text-red-700">
                    {t('applyError')}
                  </p>
                )}
                {run.data.status === 'applying' && (
                  <p role="status" className="text-sm text-sky-800">
                    {t('applying')}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <div
                    className="flex gap-1"
                    role="group"
                    aria-label={t('rowFilter')}
                  >
                    <Button
                      size="sm"
                      variant={reviewOnly ? 'ghost' : 'secondary'}
                      aria-pressed={!reviewOnly}
                      onClick={() => setReviewOnly(false)}
                    >
                      {t('allRows')}
                    </Button>
                    <Button
                      size="sm"
                      variant={reviewOnly ? 'secondary' : 'ghost'}
                      aria-pressed={reviewOnly}
                      onClick={() => setReviewOnly(true)}
                    >
                      {t('pendingRows', { count: run.data.counts.pending })}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {run.data.status === 'failed' && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void change('retry')}
                      >
                        {t('retry')}
                      </Button>
                    )}
                    {(run.data.status === 'preview' ||
                      (run.data.status === 'applied' &&
                        remaining(run.data) > 0)) && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void change('confirm')}
                      >
                        {t('confirm', { count: remaining(run.data) })}
                      </Button>
                    )}
                    {run.data.status === 'preview' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void change('cancel')}
                      >
                        {t('cancel')}
                      </Button>
                    )}
                  </div>
                </div>
                <RunRows
                  reviewOnly={reviewOnly}
                  busy={busy}
                  run={run.data}
                  onReview={(index, decision) =>
                    void act(async () => {
                      await reviewNamadRow(selectedId, index, decision);
                      await Promise.all([run.mutate(), history.mutate()]);
                    })
                  }
                />
              </>
            )}
          </DataView>
        </section>
      )}

      {history.data?.length || history.error ? (
        <section className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
          <h2 className="font-semibold">{t('manualHistory')}</h2>
          <DataView
            data={history.data}
            error={history.error}
            isLoading={history.isLoading}
            onRetry={history.refresh}
            isEmpty={(runs) => !runs?.length}
            emptyMessage={t('noRuns')}
            variant="inline"
          >
            <ul className="divide-y divide-line">
              {history.data?.map((record) => {
                const result = run.data?.id === record.id ? run.data : record;
                return (
                  <li
                    key={record.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div className="space-y-1">
                      <p className="font-medium">
                        {t('run', { id: record.id })} ·{' '}
                        <bdi>{result.child.label}</bdi> ·{' '}
                        {t(`status.${result.status}`)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {at(result.createdAt)} ·{' '}
                        {t('processed', { count: result.counts.processed })}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || selectedId === record.id}
                      onClick={() => openRun(record.id)}
                    >
                      {t('open', { id: record.id })}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </DataView>
        </section>
      ) : null}
    </div>
  );
}

function SnapshotHeading({ preview }: { preview: NamadPreview }) {
  const format = useFormatter();
  const { parent, observedAt } = preview.snapshot;
  return (
    <>
      <p className="text-sm text-slate-600">
        <bdi>{parent.label}</bdi> ·{' '}
        {format.dateTime(new Date(observedAt), 'short')}
      </p>
      <Counts counts={preview.counts} />
    </>
  );
}

function Counts({ counts }: { counts: NamadCounts }) {
  const t = useTranslations('dashboard.hotels.namad');
  const format = useFormatter();
  return (
    <dl className="flex flex-wrap gap-2" aria-live="polite">
      {(Object.keys(TONES) as NamadCategory[]).map((category) => (
        <div
          key={category}
          className={`flex gap-2 rounded-lg px-2.5 py-1 text-sm ${TONES[category]}`}
        >
          <dt>{t(`category.${category}`)}</dt>
          <dd className="font-semibold">
            {format.number(counts[category], 'integer')}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function remaining({ counts }: NamadPreview) {
  return counts.new + counts.updated + counts.unchanged - counts.processed;
}

function RunRows({
  run,
  busy,
  reviewOnly,
  onReview,
}: {
  run: NamadRun;
  busy: boolean;
  reviewOnly: boolean;
  onReview: (index: number, decision: NamadReview) => void;
}) {
  const t = useTranslations('dashboard.hotels.namad');
  const reasonText = useTranslations('dashboard.hotels.namad.reasons');
  const rows = reviewOnly
    ? run.rows.filter(({ category }) => category === 'pending')
    : run.rows;
  if (!rows.length)
    return (
      <p className="rounded-xl bg-canvas p-4 text-sm text-slate-600">
        {t(reviewOnly ? 'noPendingRows' : 'noRows')}
      </p>
    );
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {rows.map((row) => (
        <li key={row.index}>
          <details className="group">
            <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2.5 hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
              <span className="min-w-36 flex-1 space-y-0.5">
                <bdi className="block break-words text-sm font-semibold text-slate-900">
                  {row.official?.row.title ||
                    row.official?.row.titleEn ||
                    t('row', { number: row.index + 1 })}
                </bdi>
                {row.reasons[0] && (
                  <span className="block text-xs leading-5 text-slate-600 group-open:hidden">
                    {reasonText(
                      row.reasons[0] as Parameters<typeof reasonText>[0],
                    )}
                  </span>
                )}
                {!row.reasons.length && row.code && (
                  <bdi className="block text-xs text-slate-600" dir="ltr">
                    {row.code}
                  </bdi>
                )}
              </span>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  TONES[row.category]
                }`}
              >
                {row.appliedHotelId
                  ? t('status.applied')
                  : t(`category.${row.category}`)}
              </span>
              <IconChevronDown
                className="size-4 shrink-0 text-slate-500 group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-4 border-t border-line p-3 sm:p-4">
              <p className="flex flex-wrap gap-x-3 text-xs text-slate-600">
                {row.code && <bdi dir="ltr">{row.code}</bdi>}
                {row.appliedHotelId && (
                  <span>{t('appliedHotel', { id: row.appliedHotelId })}</span>
                )}
              </p>
              <NamadRowDetails row={row} />
              {!row.appliedHotelId &&
                row.category !== 'invalid' &&
                run.status !== 'applying' &&
                run.status !== 'cancelled' && (
                  <section className="border-t border-line pt-4">
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                      {t('review')}
                    </h3>
                    <NamadRowReview
                      key={`${row.index}-${row.revision}`}
                      row={row}
                      busy={busy}
                      onSave={(decision) => onReview(row.index, decision)}
                    />
                  </section>
                )}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
