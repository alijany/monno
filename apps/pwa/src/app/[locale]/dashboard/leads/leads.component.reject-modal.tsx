'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, Modal } from '@/ui/atoms';
import { IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { FormEvent, useId, useState } from 'react';
import { toast } from 'react-toastify';
import { useRejectTravelerRequest } from './leads.requests.api';
import {
  TRAVELER_REQUEST_NOTE_MAX,
  TRAVELER_REQUEST_REJECT_REASONS,
  TravelerRequestDetail,
  TravelerRequestRejectReason,
} from './leads.requests.types';

/**
 * Set a request aside with a reason. It stays listed under "Rejected" and can
 * be restored; nothing is deleted or merged into anyone's lead, and the
 * traveler is not told.
 */
export function RejectRequestModal({
  request,
  onClose,
  onRejected,
}: {
  request: TravelerRequestDetail;
  onClose: () => void;
  onRejected: (next: TravelerRequestDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.requests');
  const tCommon = useTranslations('common');
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const { submit, isLoading } = useRejectTravelerRequest(request.id);
  const [reason, setReason] = useState<TravelerRequestRejectReason | null>(null);
  const [note, setNote] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setReasonError(reason ? null : t('reasonRequired'));
    const tooLong = note.trim().length > TRAVELER_REQUEST_NOTE_MAX;
    setNoteError(tooLong ? t('noteTooLong', { max: TRAVELER_REQUEST_NOTE_MAX }) : null);
    if (!reason || tooLong) return;

    setFormError(null);
    try {
      const next = await submit({ reason, note: note.trim() || undefined });
      toast.success(t('rejected'));
      onRejected(next);
    } catch (cause) {
      // The reason and note stay as chosen.
      setFormError(errorMessage(cause, t('actionFailed')));
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="lg:min-w-[480px]">
      <form onSubmit={onSubmit} noValidate className="flex max-h-[85vh] flex-col bg-white">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-bold text-slate-900">{t('rejectTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon('close')}
            className="flex size-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-canvas hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconX className="size-5" aria-hidden />
          </button>
        </header>
        <fieldset disabled={isLoading} className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          <p className="text-[12px] leading-5 text-slate-500">{t('rejectHint')}</p>
          <div role="radiogroup" aria-labelledby={`${id}-reason`} aria-invalid={!!reasonError}>
            <p id={`${id}-reason`} className="mb-2 font-medium text-slate-700">
              {t('reason')}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {TRAVELER_REQUEST_REJECT_REASONS.map((value) => (
                <label
                  key={value}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                    reason === value
                      ? 'border-primary bg-primary-50 text-primary-700'
                      : 'border-line text-slate-700 hover:bg-canvas',
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-reason`}
                    value={value}
                    checked={reason === value}
                    onChange={() => {
                      setReason(value);
                      setReasonError(null);
                    }}
                    className="accent-primary"
                    autoFocus={value === TRAVELER_REQUEST_REJECT_REASONS[0]}
                  />
                  {t(`reasons.${value}`)}
                </label>
              ))}
            </div>
            {reasonError && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {reasonError}
              </p>
            )}
          </div>
          <Input
            textarea
            rows={3}
            label={t('note')}
            packageId={`${id}-note`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('notePlaceholder')}
            dir="auto"
            error={noteError ?? undefined}
          />
        </fieldset>
        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">
          {formError && (
            <p role="alert" className="text-sm text-red-600">
              {formError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              {isLoading ? t('rejecting') : t('confirmReject')}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('cancel')}
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
