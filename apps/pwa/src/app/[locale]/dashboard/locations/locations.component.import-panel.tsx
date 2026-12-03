'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button, Input } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { useFormatter, useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';
import { toast } from 'react-toastify';
import { useLocationImports, useStartImport } from './locations.api';
import { isActiveImport, LocationImportRun, LocationImportStatus } from './locations.types';

const STATUS_TONE: Record<LocationImportStatus, { chip: string; dot?: string }> = {
  queued: { chip: 'bg-amber-50 text-amber-700 ring-amber-100', dot: 'bg-amber-500' },
  running: { chip: 'bg-sky-50 text-sky-700 ring-sky-100', dot: 'bg-sky-500' },
  succeeded: { chip: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  failed: { chip: 'bg-red-50 text-red-700 ring-red-100' },
};

export function ImportPanel({
  imports,
}: {
  imports: ReturnType<typeof useLocationImports>;
}) {
  const t = useTranslations('dashboard.locations.import');
  const errorMessage = useApiErrorMessage();
  const { data: runs, error, isLoading, refresh } = imports;
  const { submit, isLoading: isStarting } = useStartImport();

  const [scope, setScope] = useState<'all' | 'country'>('all');
  const [iso2, setIso2] = useState('');
  const [scopeError, setScopeError] = useState<string>();
  const busy = isStarting || isActiveImport(runs?.[0]);

  const start = async (countryIso2?: string) => {
    try {
      const { created } = await submit({ countryIso2 });
      if (!created) toast.info(t('alreadyActive'));
      refresh();
    } catch (startError) {
      toast.error(errorMessage(startError, t('startError')));
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const code = iso2.trim().toUpperCase();
    if (scope === 'country' && !/^[A-Z]{2}$/.test(code)) {
      setScopeError(t('iso2Invalid'));
      return;
    }
    void start(scope === 'country' ? code : undefined);
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="max-w-2xl space-y-4" noValidate>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium text-slate-700">{t('scope')}</legend>
          {(['all', 'country'] as const).map((option) => (
            <label key={option} className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
              <input
                type="radio"
                name="import-scope"
                checked={scope === option}
                onChange={() => {
                  setScope(option);
                  setScopeError(undefined);
                }}
              />
              {t(option === 'all' ? 'scopeAll' : 'scopeCountry')}
            </label>
          ))}
        </fieldset>
        {scope === 'country' && (
          <Input
            packageId="import-iso2"
            dir="ltr"
            containerClassName="max-w-xs"
            label={t('iso2')}
            placeholder="IR"
            maxLength={2}
            autoCapitalize="characters"
            value={iso2}
            error={scopeError}
            onChange={(event) => {
              setIso2(event.target.value);
              setScopeError(undefined);
            }}
          />
        )}
        <p className="text-sm leading-6 text-slate-600">{t('scopeHint')}</p>
        <Button type="submit" className="min-h-11" disabled={busy}>
          {t(busy ? 'running' : 'start')}
        </Button>
      </form>

      <section aria-labelledby="import-history">
        <h2 id="import-history" className="mb-3 font-semibold text-slate-900">
          {t('history')}
        </h2>
        <DataView
          data={runs}
          error={error}
          isLoading={isLoading}
          isEmpty={(loaded) => !loaded?.length}
          emptyMessage={t('historyEmpty')}
          errorTitle={t('historyError.title')}
          errorMessage={t('historyError.message')}
          retryText={t('historyError.retry')}
          onRetry={refresh}
        >
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {runs?.map((run) => (
              <ImportRow
                key={run.id}
                run={run}
                retryDisabled={busy}
                onRetry={() => void start(run.countryIso2)}
              />
            ))}
          </ul>
        </DataView>
      </section>
    </div>
  );
}

function ImportRow({
  run,
  retryDisabled,
  onRetry,
}: {
  run: LocationImportRun;
  retryDisabled: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations('dashboard.locations.import');
  const format = useFormatter();
  const tone = STATUS_TONE[run.status];
  const at = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <li className="flex flex-wrap items-start gap-3 p-4 lg:p-5">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-900">
            {run.countryIso2 ? t('rowCountry', { code: run.countryIso2 }) : t('scopeAll')}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${tone.chip}`}
          >
            {tone.dot && (
              <span className={`size-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
            )}
            {t(`status.${run.status}`)}
          </span>
          {run.stage && run.status !== 'succeeded' && (
            <span className="text-[12px] text-slate-500">{t(`stage.${run.stage}`)}</span>
          )}
        </div>
        <p className="text-[12px] text-slate-500">
          {run.trigger === 'cli' ? (
            t('requestedByCli')
          ) : (
            <>
              {t('requestedBy')} <bdi>{run.requestedBy ?? t('unknownUser')}</bdi>
            </>
          )}
          <span aria-hidden="true"> · </span>
          {t('requestedAt', { at: at(run.createdAt) })}
          {run.startedAt && (
            <>
              <span aria-hidden="true"> · </span>
              {t('startedAt', { at: at(run.startedAt) })}
            </>
          )}
          {run.finishedAt && (
            <>
              <span aria-hidden="true"> · </span>
              {t('finishedAt', { at: at(run.finishedAt) })}
            </>
          )}
        </p>
        <p className="text-[12px] text-slate-500">
          {t('counts', run.counts)}
        </p>
        {run.failure && (
          <p className="text-sm leading-6 text-red-600">{t(`failure.${run.failure}`)}</p>
        )}
      </div>
      {run.status === 'failed' && (
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0"
          disabled={retryDisabled}
          onClick={onRetry}
        >
          {t('retry')}
        </Button>
      )}
    </li>
  );
}
