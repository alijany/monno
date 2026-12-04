'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { useFormatter, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
  changeNamadRun, previewNamad, reviewNamadRow, saveNamadRun, useNamadHistory, useNamadRun,
} from './hotels.api';
import { NamadRowDetails, NamadRowReview } from './hotels.component.namad-review';
import type { NamadCategory, NamadCounts, NamadPreview, NamadReview, NamadRun } from './hotels.namad.types';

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
  const [draft, setDraft] = useState<NamadPreview>();
  const [busy, setBusy] = useState(false);
  const run = useNamadRun(selectedId);
  const selectedRun = useRef<HTMLElement>(null);
  const at = (value: string) => format.dateTime(new Date(value), 'short');

  const openRun = (id: number) => {
    setDraft(undefined);
    selectRun(id);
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
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <Link href="/dashboard/hotels" className="text-sm font-medium text-primary underline">{t('back')}</Link>
        <h1 className="mt-2 text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
      </header>
      <section className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
        <label className="block space-y-2 text-sm font-medium text-slate-800">
          <span>{t('upload')}</span>
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            className="block w-full max-w-lg rounded-xl border border-line p-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              if (file.size > 90_000) {
                toast.error(t('fileError'));
                return;
              }
              void act(async () => {
                let snapshot: unknown;
                try {
                  snapshot = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
                } catch {
                  toast.error(t('fileError'));
                  return;
                }
                setDraft(await previewNamad(snapshot));
                selectRun(undefined);
              });
            }}
          />
        </label>
        <p className="text-sm text-slate-600">{t('uploadHint')}</p>
        <details className="text-sm text-slate-700">
          <summary className="cursor-pointer">{t('example')}</summary>
          <pre dir="ltr" className="mt-2 overflow-auto rounded-lg bg-slate-50 p-3 text-start text-xs">
            {JSON.stringify({
              sourceUrl: 'https://mystdash.mcth.ir/api/Eghamat/GetList',
              observedAt: '2026-12-04T10:00:00Z',
              parent: { id: '34', label: 'منطقه آزاد کيش', level: 'freeZone' },
              child: { id: '1370', label: 'کیش', level: 'settlement' },
              propertyTypeId: '1',
              coordinateOrder: 'lat,lng',
              rows: [],
            }, null, 2)}
          </pre>
        </details>
      </section>

      {draft && (
        <section className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
          <h2 className="font-semibold">{t('draft')}</h2>
          <SnapshotHeading preview={draft} />
          <RunRows preview={draft} busy={busy} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void act(async () => {
              const saved = await saveNamadRun(draft.snapshot);
              openRun(saved.id);
              await history.mutate();
            })}>{t('savePreview')}</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setDraft(undefined)}>
              {t('discard')}
            </Button>
          </div>
        </section>
      )}

      {selectedId && (
        <section ref={selectedRun} tabIndex={-1}
          className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
          <DataView data={run.data} error={run.error} isLoading={run.isLoading} onRetry={run.refresh}>
            {run.data && (
              <>
                <h2 className="font-semibold">{t('run', { id: run.data.id })} · {t(`status.${run.data.status}`)}</h2>
                <SnapshotHeading preview={run.data} />
                {run.data.failure && <p role="alert" className="text-sm text-red-700">{t('applyError')}</p>}
                {run.data.status === 'applying' && <p role="status" className="text-sm text-sky-800">{t('applying')}</p>}
                <RunRows preview={run.data} busy={busy} run={run.data} onReview={(index, decision) =>
                  void act(async () => {
                    await reviewNamadRow(selectedId, index, decision);
                    await Promise.all([run.mutate(), history.mutate()]);
                  })}
                />
                <div className="flex flex-wrap gap-2">
                  {run.data.status === 'failed' && (
                    <Button size="sm" disabled={busy} onClick={() => void change('retry')}>{t('retry')}</Button>
                  )}
                  {['preview', 'applied'].includes(run.data.status) && (
                    <Button size="sm" disabled={busy || (run.data.status === 'applied' && !remaining(run.data))}
                      onClick={() => void change('confirm')}>
                      {t('confirm', { count: remaining(run.data) })}
                    </Button>
                  )}
                  {run.data.status === 'preview' && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void change('cancel')}>
                      {t('cancel')}
                    </Button>
                  )}
                </div>
              </>
            )}
          </DataView>
        </section>
      )}

      <section className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
        <h2 className="font-semibold">{t('history')}</h2>
        <DataView data={history.data} error={history.error} isLoading={history.isLoading} onRetry={history.refresh}
          isEmpty={(runs) => !runs?.length} emptyMessage={t('noRuns')} variant="inline">
          <ul className="divide-y divide-line">
            {history.data?.map((record) => {
              const result = run.data?.id === record.id ? run.data : record;
              return (
                <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="space-y-1">
                    <p className="font-medium">
                      {t('run', { id: record.id })} · <bdi>{result.child.label}</bdi> · {t(`status.${result.status}`)}
                    </p>
                    <p className="text-xs text-slate-500">{at(result.createdAt)} · {t('processed', { count: result.counts.processed })}</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={busy || selectedId === record.id}
                    onClick={() => openRun(record.id)}>{t('open', { id: record.id })}</Button>
                </li>
              );
            })}
          </ul>
        </DataView>
      </section>
    </div>
  );
}

function SnapshotHeading({ preview }: { preview: NamadPreview }) {
  const format = useFormatter();
  const { parent, child, observedAt } = preview.snapshot;
  return (
    <>
      <p className="text-sm text-slate-700">
        <bdi>{parent.label}</bdi> / <bdi>{child.label}</bdi> · {format.dateTime(new Date(observedAt), 'short')}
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
        <div key={category} className={`flex gap-2 rounded-lg px-2.5 py-1 text-sm ${TONES[category]}`}>
          <dt>{t(`category.${category}`)}</dt>
          <dd className="font-semibold">{format.number(counts[category], 'integer')}</dd>
        </div>
      ))}
    </dl>
  );
}

function remaining({ counts }: NamadPreview) {
  return counts.new + counts.updated + counts.unchanged - counts.processed;
}

function RunRows({ preview, run, busy, onReview }: {
  preview: NamadPreview;
  run?: NamadRun;
  busy: boolean;
  onReview?: (index: number, decision: NamadReview) => void;
}) {
  const t = useTranslations('dashboard.hotels.namad');
  if (!preview.rows.length) return <p className="text-sm text-slate-700">{t('noRows')}</p>;
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {preview.rows.map((row) => (
        <li key={row.index} className="p-3">
          <details>
            <summary className="cursor-pointer text-sm font-medium">
              <span className="ms-2">
                <bdi>{row.official?.row.title || row.official?.row.titleEn || t('row', { number: row.index + 1 })}</bdi>
                {row.code && <> · <bdi>{row.code}</bdi></>}
              </span>
              <span className={`ms-2 rounded-lg px-2 py-0.5 text-xs ${TONES[row.category]}`}>
                {t(`category.${row.category}`)}
              </span>
              {row.appliedHotelId && <span className="ms-2 text-xs text-slate-600">{t('appliedHotel', { id: row.appliedHotelId })}</span>}
            </summary>
            <div className="mt-3">
              <NamadRowDetails row={row} />
              {run && onReview && !row.appliedHotelId && row.category !== 'invalid' &&
                run.status !== 'applying' && run.status !== 'cancelled' && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-medium text-primary">{t('review')}</summary>
                    <NamadRowReview key={`${row.index}-${row.revision}`} row={row} busy={busy}
                      onSave={(decision) => onReview(row.index, decision)} />
                  </details>
                )}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
