'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button, Input, Modal } from '@/ui/atoms';
import { IconLock, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { toast } from 'react-toastify';
import { useCloseLead, useCorrectOutcome, useReopenLead } from './leads.api';
import { useLeadTime } from './leads.component.follow-up';
import { LEAD_LIMITS, LeadDetail } from './leads.types';

/**
 * A closed lead says so once, with its outcome in the agency's own words — or
 * that none was recorded — and offers the two ways back: correct the outcome,
 * or reopen. Closing is work tracking; nothing here claims a sale.
 */
export function ClosedLeadBanner({
  lead,
  canWrite,
  onCorrect,
  onChanged,
}: {
  lead: LeadDetail;
  canWrite: boolean;
  onCorrect: () => void;
  onChanged: (lead: LeadDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.lifecycle');
  const errorMessage = useApiErrorMessage();
  const time = useLeadTime();
  // One key per closed state: a retried reopen is answered, not repeated.
  const [requestKey] = useState(() => crypto.randomUUID());
  const { submit, isLoading } = useReopenLead(lead.id);

  const reopen = async () => {
    try {
      const updated = await submit({ requestKey });
      toast.success(t('reopened'));
      onChanged(updated);
    } catch (error) {
      toast.error(errorMessage(error, t('failed')));
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-500 ring-1 ring-line">
            <IconLock className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900">{t('closedTitle')}</h2>
            {lead.closedAt && (
              <p className="text-[12px] text-slate-500">
                {t('closedAt', { date: time.date(lead.closedAt) })}
              </p>
            )}
            {lead.outcomeLabel ? (
              <p className="mt-2 break-words text-sm font-medium text-slate-800">
                <bdi>{lead.outcomeLabel}</bdi>
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-500">{t('outcomeUnknown')}</p>
            )}
            {lead.outcomeNote && (
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
                {lead.outcomeNote}
              </p>
            )}
          </div>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={reopen} disabled={isLoading}>
              {isLoading ? t('reopening') : t('reopen')}
            </Button>
            <Button size="sm" variant="outline" onClick={onCorrect}>
              {t('correct')}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Close a lead, or correct the outcome of a closed one. Both fields are
 * optional and free text; suggestions are only this agency's own earlier
 * outcomes. Callers remount it per opening (a changing `key`).
 */
export function LeadOutcomeModal({
  isOpen,
  mode,
  lead,
  outcomeLabels,
  onClose,
  onSaved,
}: {
  isOpen: boolean;
  mode: 'close' | 'correct';
  lead: LeadDetail;
  outcomeLabels: string[];
  onClose: () => void;
  onSaved: (lead: LeadDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.closeForm');
  const tCommon = useTranslations('common');
  const tForm = useTranslations('dashboard.leads.form');
  const errorMessage = useApiErrorMessage();
  const id = useId();
  // A re-close starts from the outcome the lead last carried.
  const [label, setLabel] = useState(lead.outcomeLabel ?? '');
  const [note, setNote] = useState(lead.outcomeNote ?? '');
  const [fieldError, setFieldError] = useState<'label' | 'note' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const close = useCloseLead(lead.id);
  const correct = useCorrectOutcome(lead.id);
  const isLoading = close.isLoading || correct.isLoading;

  const changed = () => {
    setRequestKey(null);
    setError(null);
    setFieldError(null);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (label.trim().length > LEAD_LIMITS.outcomeLabel) return setFieldError('label');
    if (note.trim().length > LEAD_LIMITS.outcomeNote) return setFieldError('note');

    const key = requestKey ?? crypto.randomUUID();
    setRequestKey(key);
    const payload = {
      requestKey: key,
      outcomeLabel: label.trim(),
      outcomeNote: note.trim(),
    };
    try {
      const updated =
        mode === 'close'
          ? await close.submit(payload)
          : await correct.submit(payload);
      toast.success(t(mode === 'close' ? 'closed' : 'corrected'));
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(errorMessage(err, t('failed')));
    }
  };

  const listId = `${id}-outcomes`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="lg:min-w-[520px]">
      <form onSubmit={save} noValidate className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-bold text-slate-900">
            {t(mode === 'close' ? 'closeTitle' : 'correctTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon('close')}
            className="flex size-11 items-center justify-center rounded-lg text-slate-400 transition-colors duration-200 ease-out hover:bg-canvas hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconX className="size-5" aria-hidden />
          </button>
        </header>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          {mode === 'close' && (
            <p className="text-sm leading-6 text-slate-600">
              {t('body')}
              {lead.nextAction && <> {t('pendingAction')}</>}
            </p>
          )}

          <div>
            <Input
              label={t('outcomeLabel')}
              packageId={`${id}-label`}
              value={label}
              onChange={(event) => {
                setLabel(event.target.value);
                changed();
              }}
              placeholder={t('outcomePlaceholder')}
              list={listId}
              error={fieldError === 'label' ? t('tooLong') : undefined}
              aria-describedby={`${listId}-hint`}
              autoFocus
            />
            <p id={`${listId}-hint`} className="mt-1 text-xs text-slate-500">
              {t('outcomeHint')}
            </p>
            <datalist id={listId}>
              {outcomeLabels.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          </div>

          <Input
            textarea
            rows={3}
            label={t('outcomeNote')}
            packageId={`${id}-note`}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              changed();
            }}
            error={fieldError === 'note' ? t('tooLong') : undefined}
          />
        </div>

        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              {mode === 'close'
                ? isLoading
                  ? t('closing')
                  : t('close')
                : isLoading
                  ? t('correcting')
                  : t('correct')}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              {tForm('cancel')}
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
