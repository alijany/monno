'use client';

import { useAuth } from '@/components/auth/auth.context.provider';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import type { ApiError } from '@/libs/api/api.types.error';
import { Button, Input, Modal } from '@/ui/atoms';
import { IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { toast } from 'react-toastify';
import { useCreateLead, useUpdateLead } from './leads.api';
import { useAcceptTravelerRequest } from './leads.requests.api';
import { TravelerRequestDetail } from './leads.requests.types';
import { NestedTourReference } from './leads.component.tour-reference';
import {
  LEAD_LIMITS,
  LeadDetail,
  LeadInformationPayload,
  LeadOptions,
} from './leads.types';

/** One editable row; `key` is React's, `id` is the server's stable entry id. */
interface EntryRow {
  key: string;
  id?: string;
  label: string;
  value: string;
}

interface FormState {
  title: string;
  contactName: string;
  contactDetails: string;
  sourceLabel: string;
  notes: string;
  entries: EntryRow[];
  ownerUserId: string;
}

type FieldErrors = Partial<
  Record<'title' | 'contactName' | 'contactDetails' | 'sourceLabel' | 'notes', string>
> & { entries?: Record<string, string> };

export const selectClassName =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition-colors duration-200 ease-out focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary';

const initialState = (lead?: LeadDetail): FormState => ({
  title: lead?.title ?? '',
  contactName: lead?.contactName ?? '',
  contactDetails: lead?.contactDetails ?? '',
  sourceLabel: lead?.sourceLabel ?? '',
  notes: lead?.notes ?? '',
  entries: (lead?.entries ?? []).map((entry) => ({ ...entry, key: entry.id })),
  ownerUserId: '',
});

/** What the traveler sent, as a starting point staff can change. */
const requestState = (
  request: TravelerRequestDetail,
  title: string,
): FormState => ({
  title: title.slice(0, LEAD_LIMITS.title),
  contactName: (request.contactName ?? '').slice(0, LEAD_LIMITS.contactName),
  contactDetails: request.phone,
  sourceLabel: '',
  notes: request.message ?? '',
  entries: [],
  ownerUserId: '',
});

const SCALAR_LIMITS = {
  title: LEAD_LIMITS.title,
  contactName: LEAD_LIMITS.contactName,
  contactDetails: LEAD_LIMITS.contactDetails,
  sourceLabel: LEAD_LIMITS.sourceLabel,
  notes: LEAD_LIMITS.notes,
} as const;

/**
 * Capture a lead, or edit the information it carries. Only the title is
 * required; everything else is what the staff member chooses to keep.
 *
 * Callers remount it per opening (a changing `key`), so every opening starts
 * from the lead as it is now rather than from a previous draft.
 *
 * Each submit carries a request key that survives a failed attempt while the
 * form is unchanged, so a retry after a dropped response is answered by the
 * server instead of creating a second lead. Any edit starts a new key.
 */
export function LeadFormModal({
  isOpen,
  lead,
  fromRequest,
  options,
  onClose,
  onSaved,
}: {
  isOpen: boolean;
  /** Present when editing; absent when capturing a new lead. */
  lead?: LeadDetail;
  /**
   * Accepting a traveler request: the form starts from what the traveler
   * sent, every field stays editable, and saving turns the request into this
   * one lead instead of creating an unrelated one.
   */
  fromRequest?: TravelerRequestDetail;
  options?: LeadOptions;
  onClose: () => void;
  onSaved: (lead: LeadDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.form');
  const tDetail = useTranslations('dashboard.leads.detail');
  const tCommon = useTranslations('common');
  const errorMessage = useApiErrorMessage();
  const { user } = useAuth();
  const listId = useId();
  const [form, setForm] = useState<FormState>(() =>
    fromRequest
      ? requestState(fromRequest, t('requestTitle', {
          tour: fromRequest.tour.title ?? t('requestTitleNoTour'),
          who: fromRequest.contactName || fromRequest.phone,
        }))
      : initialState(lead),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const create = useCreateLead();
  const update = useUpdateLead(lead?.id ?? 0);
  const accept = useAcceptTravelerRequest(fromRequest?.id ?? 0);
  const isSaving = create.isLoading || update.isLoading || accept.isLoading;

  const change = (patch: Partial<FormState>) => {
    setForm((current) => ({ ...current, ...patch }));
    // A different form is a different command.
    setRequestKey(null);
    setFormError(null);
  };

  const changeEntry = (key: string, patch: Partial<EntryRow>) => {
    change({
      entries: form.entries.map((entry) =>
        entry.key === key ? { ...entry, ...patch } : entry,
      ),
    });
    if (errors.entries?.[key]) {
      const rest = { ...errors.entries };
      delete rest[key];
      setErrors({ ...errors, entries: rest });
    }
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!form.title.trim()) next.title = t('titleRequired');
    for (const field of Object.keys(SCALAR_LIMITS) as (keyof typeof SCALAR_LIMITS)[]) {
      if (form[field].trim().length > SCALAR_LIMITS[field]) next[field] = t('tooLong');
    }
    const entryErrors: Record<string, string> = {};
    for (const entry of form.entries) {
      if (entry.value.trim() && !entry.label.trim()) {
        entryErrors[entry.key] = t('entryLabelRequired');
      } else if (
        entry.label.trim().length > LEAD_LIMITS.entryLabel ||
        entry.value.trim().length > LEAD_LIMITS.entryValue
      ) {
        entryErrors[entry.key] = t('tooLong');
      }
    }
    if (Object.keys(entryErrors).length) next.entries = entryErrors;
    return next;
  };

  /** Server field issues land next to the field that caused them. */
  const serverFieldErrors = (
    error: ApiError,
    rows: EntryRow[],
  ): FieldErrors | null => {
    if (error.code !== 'validation.failed' || !error.issues?.length) return null;
    const next: FieldErrors = {};
    for (const issue of error.issues) {
      const entry = /^entries\.(\d+)\./.exec(issue.field);
      if (entry) {
        const row = rows[Number(entry[1])];
        if (row) next.entries = { ...next.entries, [row.key]: t('tooLong') };
        continue;
      }
      if (issue.field in SCALAR_LIMITS) {
        next[issue.field as keyof typeof SCALAR_LIMITS] =
          issue.field === 'title' && issue.rules.includes('isNotEmpty')
            ? t('titleRequired')
            : t('tooLong');
      }
    }
    return Object.keys(next).length ? next : null;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    // Fully empty rows are a press of "add" that was never used — not data.
    const rows = form.entries.filter(
      (entry) => entry.label.trim() || entry.value.trim(),
    );
    const information: LeadInformationPayload = {
      title: form.title.trim(),
      contactName: form.contactName.trim(),
      contactDetails: form.contactDetails.trim(),
      sourceLabel: form.sourceLabel.trim(),
      notes: form.notes.trim(),
      entries: rows.map((entry) => ({
        ...(entry.id ? { id: entry.id } : {}),
        label: entry.label.trim(),
        value: entry.value.trim(),
      })),
    };
    const key = requestKey ?? crypto.randomUUID();
    setRequestKey(key);

    const owner = form.ownerUserId
      ? { ownerUserId: Number(form.ownerUserId) }
      : {};
    try {
      const saved = lead
        ? await update.submit({ requestKey: key, ...information })
        : fromRequest
          ? await accept.submit({ requestKey: key, ...information, ...owner })
          : await create.submit({ requestKey: key, ...information, ...owner });
      toast.success(t(lead ? 'saved' : fromRequest ? 'accepted' : 'created'));
      onSaved(saved);
      onClose();
    } catch (error) {
      const fieldErrors = serverFieldErrors(error as ApiError, rows);
      if (fieldErrors) setErrors(fieldErrors);
      else setFormError(errorMessage(error, t('failed')));
    }
  };

  const sourceListId = `${listId}-sources`;
  const entryListId = `${listId}-entries`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="lg:min-w-[640px]">
      <form onSubmit={submit} noValidate className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-bold text-slate-900">
            {t(lead ? 'editTitle' : fromRequest ? 'acceptTitle' : 'createTitle')}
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
          {fromRequest && (
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-5 text-slate-600">
              {t('acceptHint')}
            </p>
          )}
          <Input
            label={t('titleLabel')}
            packageId={`${listId}-title`}
            value={form.title}
            onChange={(event) => {
              change({ title: event.target.value });
              if (errors.title) setErrors({ ...errors, title: undefined });
            }}
            placeholder={t('titlePlaceholder')}
            error={errors.title}
            aria-invalid={!!errors.title}
            aria-required
            autoFocus
          />

          <div className="flex flex-col gap-4 border-t border-line pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {t('optionalTitle')}
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('contactName')}
                packageId={`${listId}-contactName`}
                value={form.contactName}
                onChange={(event) => change({ contactName: event.target.value })}
                placeholder={t('contactNamePlaceholder')}
                error={errors.contactName}
              />
              <Input
                label={t('contactDetails')}
                packageId={`${listId}-contactDetails`}
                value={form.contactDetails}
                onChange={(event) => change({ contactDetails: event.target.value })}
                placeholder={t('contactDetailsPlaceholder')}
                error={errors.contactDetails}
                dir="auto"
              />
            </div>

            <div>
              <Input
                label={t('source')}
                packageId={`${listId}-source`}
                value={form.sourceLabel}
                onChange={(event) => change({ sourceLabel: event.target.value })}
                placeholder={t('sourcePlaceholder')}
                error={errors.sourceLabel}
                list={sourceListId}
                aria-describedby={`${sourceListId}-hint`}
              />
              <p id={`${sourceListId}-hint`} className="mt-1 text-xs text-slate-500">
                {t('sourceHint')}
              </p>
              <datalist id={sourceListId}>
                {options?.sourceLabels.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
            </div>

            <Input
              textarea
              rows={3}
              label={t('notes')}
              packageId={`${listId}-notes`}
              value={form.notes}
              onChange={(event) => change({ notes: event.target.value })}
              placeholder={t('notesPlaceholder')}
              error={errors.notes}
            />
            {/* Checking a tour while writing stacks a reference above this
                form; everything typed here stays as it is. */}
            <NestedTourReference />

            <fieldset className="flex flex-col gap-3">
              {/* A legend is not a flex item, so it carries its own spacing. */}
              <legend className="mb-1 font-medium text-slate-700">
                {t('entriesTitle')}
              </legend>
              <p className="text-xs text-slate-500">{t('entriesHint')}</p>
              <datalist id={entryListId}>
                {options?.entryLabels.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>

              {form.entries.map((entry) => (
                <div key={entry.key} className="flex items-start gap-2">
                  <div className="grid min-w-0 grow gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                    <Input
                      aria-label={t('entryLabel')}
                      value={entry.label}
                      onChange={(event) =>
                        changeEntry(entry.key, { label: event.target.value })
                      }
                      placeholder={t('entryLabelPlaceholder')}
                      list={entryListId}
                      error={errors.entries?.[entry.key]}
                      aria-invalid={!!errors.entries?.[entry.key]}
                    />
                    <Input
                      aria-label={t('entryValue')}
                      value={entry.value}
                      onChange={(event) =>
                        changeEntry(entry.key, { value: event.target.value })
                      }
                      placeholder={t('entryValuePlaceholder')}
                      dir="auto"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      change({
                        entries: form.entries.filter((row) => row.key !== entry.key),
                      })
                    }
                    aria-label={
                      entry.label.trim()
                        ? t('removeEntry', { label: entry.label.trim() })
                        : t('removeEmptyEntry')
                    }
                    className="flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors duration-200 ease-out hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <IconTrash className="size-4" aria-hidden />
                  </button>
                </div>
              ))}

              {form.entries.length < LEAD_LIMITS.entries && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    change({
                      entries: [
                        ...form.entries,
                        { key: crypto.randomUUID(), label: '', value: '' },
                      ],
                    })
                  }
                  className="gap-1.5 self-start"
                >
                  <IconPlus className="size-4" aria-hidden />
                  {t('addEntry')}
                </Button>
              )}
            </fieldset>

            {!lead && !!options?.assignees.length && (
              <label className="flex flex-col gap-2">
                <span className="font-medium text-slate-700">{t('owner')}</span>
                <select
                  value={form.ownerUserId}
                  onChange={(event) => change({ ownerUserId: event.target.value })}
                  className={selectClassName}
                >
                  <option value="">{t('unassigned')}</option>
                  {options.assignees.map((person) => (
                    <option key={person.userId} value={person.userId}>
                      {person.userId === user?.id
                        ? tDetail('you', { name: person.name })
                        : person.name}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500">{t('ownerHint')}</span>
              </label>
            )}
          </div>
        </div>

        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">
          {formError && (
            <p role="alert" className="text-sm text-red-600">
              {formError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? t(lead ? 'saving' : fromRequest ? 'accepting' : 'creating')
                : t(lead ? 'save' : fromRequest ? 'accept' : 'create')}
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
