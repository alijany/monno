'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconCheck, IconUpload, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useImportProxyUris } from './proxy.api';
import { ProxyImportResponse } from './proxy.types';

/**
 * Paste a subscription, get one verdict per line.
 *
 * A single success toast would be the wrong shape for this endpoint: providers
 * hand out twenty upstreams at once, the backend imports every line that parses
 * and reports the rest individually, and the operator's next move is to fix the
 * two lines that failed — which they cannot do if the response collapses to
 * "done".
 */
export function ImportUpstreamsModal({
  isOpen,
  onClose,
  onImported,
}: {
  isOpen: boolean;
  onClose: () => void;
  onImported?: () => void;
}) {
  const t = useTranslations('dashboard.proxies.import');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const importUris = useImportProxyUris();

  const [text, setText] = useState('');
  const [report, setReport] = useState<ProxyImportResponse | undefined>();
  const [failure, setFailure] = useState<string | undefined>();

  useEffect(() => {
    if (isOpen) {
      setText('');
      setReport(undefined);
      setFailure(undefined);
    }
  }, [isOpen]);

  const submit = async () => {
    if (!text.trim()) {
      setFailure(t('errors.required'));
      return;
    }

    setFailure(undefined);
    try {
      const result = await importUris.submit({ uris: text });
      setReport(result);
      // Cleared the moment the server has them, partial failure included: a
      // subscription line is a credential, and leaving the paste on screen is
      // the same leak as printing it. The verdicts carry line numbers and the
      // reason each one failed, which is what the operator takes back to the
      // subscription they pasted from.
      setText('');
      onImported?.();
    } catch (err) {
      setFailure(errorMessage(err, t('errors.failed')));
    }
  };

  const failures = report?.results.filter((line) => !line.imported) ?? [];
  const imported = report?.results.filter((line) => line.imported) ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="flex flex-col overflow-hidden bg-white lg:min-w-[560px]"
    >
      <div className="flex max-h-[85vh] flex-col gap-4 overflow-auto p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-800">{t('title')}</h2>
            <p className="mt-1 text-[12px] leading-5 text-slate-500">
              {t('intro')}
            </p>
          </div>
          <Button
            variant="outline"
            className="!px-2"
            aria-label={t('close')}
            onClick={onClose}
          >
            <IconX className="size-4" />
          </Button>
        </div>

        <Input
          textarea
          rows={8}
          label={t('label')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('placeholder')}
          dir="ltr"
          className="font-mono text-[12px] ltr:text-left"
          disabled={importUris.isLoading}
        />

        {report && (
          <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3">
            <p className="text-[12px] font-medium text-slate-700">
              {t('summary', {
                imported: format.number(report.imported),
                failed: format.number(report.failed),
              })}
            </p>

            {imported.length > 0 && (
              <ul className="flex flex-col gap-1">
                {imported.map((line) => (
                  <li
                    key={line.line}
                    className="flex items-center gap-2 text-[12px] text-slate-600"
                  >
                    <IconCheck className="size-3.5 shrink-0 text-emerald-600" />
                    {t('addedLine', {
                      line: format.number(line.line),
                      name: line.remark ?? line.tag ?? '',
                    })}
                  </li>
                ))}
              </ul>
            )}

            {failures.length > 0 && (
              <ul className="flex flex-col gap-1">
                {failures.map((line) => (
                  <li
                    key={line.line}
                    className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[12px] leading-5 text-red-700"
                  >
                    {t('failedLine', { line: format.number(line.line) })}{' '}
                    <span dir="ltr">{line.error}</span>
                  </li>
                ))}
              </ul>
            )}

            {report.reconcile.error && (
              <p className="text-[12px] leading-5 text-amber-700">
                {t('reconcileFailed')}
              </p>
            )}
          </div>
        )}

        {failure && (
          <p className="text-sm text-red-600" role="alert">
            {failure}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {report && !report.failed ? t('close') : t('cancel')}
          </Button>
          <Button
            onClick={submit}
            disabled={importUris.isLoading}
            className="gap-1.5"
          >
            <IconUpload className="size-4" />
            {importUris.isLoading ? t('submitting') : t('action')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
