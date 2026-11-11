'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, Modal } from '@/ui/atoms';
import { Calendar } from '@/ui/molecules';
import { IconCalendarEvent, IconCheck, IconX } from '@tabler/icons-react';
import { useNow, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { toast } from 'react-toastify';
import {
  useClearNextAction,
  useCompleteNextAction,
  useSetNextAction,
} from './leads.api';
import { useLeadTime, WorkStateChip } from './leads.component.follow-up';
import { NestedTourReference } from './leads.component.tour-reference';
import {
  calendarDayOf,
  endOfPickedDay,
  instantAt,
  timeOf,
  workState,
} from './leads.time';
import { LEAD_LIMITS, LeadDetail } from './leads.types';

/**
 * The lead's one next action: what to do, and optionally by when. It is the
 * team's own work list — nothing here contacts the customer or sets a
 * reminder, and the panel says so.
 */
export function NextActionPanel({
  lead,
  canWrite,
  onPlan,
  onChanged,
}: {
  lead: LeadDetail;
  canWrite: boolean;
  onPlan: () => void;
  onChanged: (lead: LeadDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.nextAction');
  const time = useLeadTime();
  const now = useNow({ updateInterval: 60_000 });
  const action = lead.nextAction;

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
        {action && <WorkStateChip state={workState(lead, now, time.timeZone)} />}
      </div>

      {lead.status === 'closed' ? (
        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm leading-6 text-slate-500">
          {t('closedHint')}
        </p>
      ) : action ? (
        <>
          <p className="mt-2 break-words text-sm leading-6 text-slate-800">
            <bdi>{action.text}</bdi>
          </p>
          {action.dueAt && (
            <p className="mt-0.5 text-[12px] text-slate-500">
              <time dateTime={action.dueAt}>
                {time.due(action.dueAt, action.allDay)}
              </time>
            </p>
          )}
          {canWrite && (
            // Keyed by the action, so a retry keeps its request key while a
            // different action always gets fresh ones.
            <ActionCommands
              key={action.id}
              leadId={lead.id}
              actionId={action.id}
              onEdit={onPlan}
              onChanged={onChanged}
            />
          )}
        </>
      ) : (
        <div className="mt-2 flex flex-col items-start gap-3">
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm leading-6 text-slate-500">
            {t('none')}
          </p>
          {canWrite && (
            <Button size="sm" variant="outline" onClick={onPlan} className="gap-1.5">
              <IconCalendarEvent className="size-4" aria-hidden />
              {t('set')}
            </Button>
          )}
        </div>
      )}

      <p className="mt-3 text-[12px] leading-5 text-slate-500">{t('internalHint')}</p>
    </section>
  );
}

function ActionCommands({
  leadId,
  actionId,
  onEdit,
  onChanged,
}: {
  leadId: number;
  actionId: string;
  onEdit: () => void;
  onChanged: (lead: LeadDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.nextAction');
  const errorMessage = useApiErrorMessage();
  const complete = useCompleteNextAction(leadId);
  const clear = useClearNextAction(leadId);
  const [keys] = useState(() => ({
    complete: crypto.randomUUID(),
    clear: crypto.randomUUID(),
  }));
  const busy = complete.isLoading || clear.isLoading;

  const run = async (command: 'complete' | 'clear') => {
    try {
      const mutation = command === 'complete' ? complete : clear;
      const updated = await mutation.submit({
        requestKey: keys[command],
        actionId,
      });
      toast.success(t(command === 'complete' ? 'completed' : 'cleared'));
      onChanged(updated);
    } catch (error) {
      toast.error(errorMessage(error, t('failed')));
    }
  };

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <Button size="sm" onClick={() => run('complete')} disabled={busy} className="gap-1.5">
        <IconCheck className="size-4" aria-hidden />
        {complete.isLoading ? t('completing') : t('complete')}
      </Button>
      <Button size="sm" variant="outline" onClick={onEdit} disabled={busy}>
        {t('edit')}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => run('clear')} disabled={busy}>
        {clear.isLoading ? t('clearing') : t('clear')}
      </Button>
    </div>
  );
}

/**
 * Plan a next action, or edit the current one. Text is always required; the
 * date is optional, and a date without a time means "by the end of that day".
 * The form remembers which action it was opened on, so the API refuses it if a
 * colleague completed or replaced that action meanwhile.
 *
 * Callers remount it per opening (a changing `key`).
 */
export function NextActionModal({
  isOpen,
  lead,
  onClose,
  onSaved,
}: {
  isOpen: boolean;
  lead: LeadDetail;
  onClose: () => void;
  onSaved: (lead: LeadDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.nextActionForm');
  const tCommon = useTranslations('common');
  const tForm = useTranslations('dashboard.leads.form');
  const errorMessage = useApiErrorMessage();
  const time = useLeadTime();
  const id = useId();
  const action = lead.nextAction;
  const existingDue = action?.dueAt ? new Date(action.dueAt) : null;

  const [opened] = useState(() => new Date());
  const [text, setText] = useState(action?.text ?? '');
  const [dated, setDated] = useState(!!existingDue);
  const [day, setDay] = useState<Date>(() =>
    calendarDayOf(existingDue ?? opened, time.timeZone),
  );
  const [clock, setClock] = useState(() =>
    existingDue && !action?.allDay ? timeOf(existingDue, time.timeZone) : '',
  );
  const [textError, setTextError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const { submit, isLoading } = useSetNextAction(lead.id);

  const changed = () => {
    setRequestKey(null);
    setError(null);
  };

  const dueAt = dated
    ? clock
      ? instantAt(day, clock, time.timeZone)
      : endOfPickedDay(day, time.timeZone)
    : null;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return setTextError(t('textRequired'));
    if (trimmed.length > LEAD_LIMITS.nextAction) return setTextError(t('tooLong'));

    const key = requestKey ?? crypto.randomUUID();
    setRequestKey(key);
    try {
      const updated = await submit({
        requestKey: key,
        ...(action ? { actionId: action.id } : {}),
        text: trimmed,
        dueAt: dueAt ? dueAt.toISOString() : null,
        allDay: !!dueAt && !clock,
      });
      toast.success(t('saved'));
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(errorMessage(err, t('failed')));
    }
  };

  // An action already past due stays selectable; otherwise start from today.
  const earliest =
    existingDue && existingDue.getTime() < opened.getTime() ? existingDue : opened;

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="lg:min-w-[560px]">
      <form onSubmit={save} noValidate className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-bold text-slate-900">
            {t(action ? 'editTitle' : 'createTitle')}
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
          <Input
            label={t('textLabel')}
            packageId={`${id}-text`}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setTextError(null);
              changed();
            }}
            placeholder={t('textPlaceholder')}
            error={textError ?? undefined}
            aria-invalid={!!textError}
            aria-required
            autoFocus
          />
          <NestedTourReference />

          <fieldset>
            <legend className="mb-2 font-medium text-slate-700">{t('when')}</legend>
            <div className="grid max-w-sm grid-cols-2 gap-1 rounded-xl border border-line bg-slate-50 p-1">
              {([false, true] as const).map((option) => (
                <button
                  key={String(option)}
                  type="button"
                  aria-pressed={dated === option}
                  onClick={() => {
                    setDated(option);
                    changed();
                  }}
                  className={cn(
                    'min-h-11 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    dated === option
                      ? 'bg-primary text-primary-ink'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  {t(option ? 'withDate' : 'noDate')}
                </button>
              ))}
            </div>
          </fieldset>

          {dated && (
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <Calendar
                selectedDates={[day]}
                minSelectableDate={calendarDayOf(earliest, time.timeZone)}
                onSelectDates={(dates) => {
                  setDay(dates.at(-1) ?? day);
                  changed();
                }}
              />
              <div className="flex flex-col gap-2 sm:w-44">
                <Input
                  type="time"
                  label={t('timeLabel')}
                  packageId={`${id}-time`}
                  value={clock}
                  dir="ltr"
                  onChange={(event) => {
                    setClock(event.target.value);
                    changed();
                  }}
                />
                {clock && (
                  <button
                    type="button"
                    onClick={() => {
                      setClock('');
                      changed();
                    }}
                    className="self-start rounded-lg px-2 py-1 text-[13px] font-medium text-primary-700 transition-colors duration-200 ease-out hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t('clearTime')}
                  </button>
                )}
                <p className="text-xs leading-5 text-slate-500">
                  {dueAt && time.due(dueAt.toISOString(), !clock)}
                </p>
                {!clock && (
                  <p className="text-xs leading-5 text-slate-500">{t('timeHint')}</p>
                )}
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              {isLoading ? t('saving') : t('save')}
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
