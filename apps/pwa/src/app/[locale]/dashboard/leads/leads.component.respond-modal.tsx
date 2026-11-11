'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, Modal } from '@/ui/atoms';
import { Calendar } from '@/ui/molecules';
import { IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { useRecordLeadResponse } from './leads.api';
import { useLeadTime } from './leads.component.follow-up';
import { calendarDayOf, instantAt, timeOf } from './leads.time';
import { LeadDetail } from './leads.types';

/** How far back a reported response may be placed on the calendar. */
const EARLIEST_DAYS = 365;

/**
 * "I responded": the staff member's own report that they contacted the
 * customer somewhere else. Nothing is sent from here — the copy says so,
 * because a button on a lead page could easily be read as "send a reply".
 *
 * The request key belongs to one intent: it survives a failed attempt and is
 * replaced only when the reported time changes.
 */
export function RespondModal({
  isOpen,
  leadId,
  onClose,
  onRecorded,
}: {
  isOpen: boolean;
  leadId: number;
  onClose: () => void;
  onRecorded: (lead: LeadDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.respond');
  const tForm = useTranslations('dashboard.leads.form');
  const tCommon = useTranslations('common');
  const leadTime = useLeadTime();
  const timeZone = leadTime.timeZone;
  const errorMessage = useApiErrorMessage();
  const id = useId();
  // Callers remount this per opening (a changing `key`), so these
  // initialisers run once for each new report.
  // Times are read in the viewer's own zone, like every lead date.
  const [opened] = useState(() => new Date());
  const [earliest] = useState(() =>
    calendarDayOf(
      new Date(opened.getTime() - EARLIEST_DAYS * 86_400_000),
      timeZone,
    ),
  );
  const [mode, setMode] = useState<'now' | 'earlier'>('now');
  const [day, setDay] = useState<Date>(() => calendarDayOf(opened, timeZone));
  const [time, setTime] = useState(() => timeOf(opened, timeZone));
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [isFuture, setIsFuture] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { submit, isLoading } = useRecordLeadResponse(leadId);

  const occurredAt = useMemo(
    () => (mode === 'earlier' && time ? instantAt(day, time, timeZone) : null),
    [mode, day, time, timeZone],
  );

  /** A new reported time is a new report: new key, fresh future check. */
  const changed = (next: { mode?: 'now' | 'earlier'; day?: Date; time?: string }) => {
    const nextMode = next.mode ?? mode;
    const nextTime = next.time ?? time;
    const instant =
      nextMode === 'earlier' && nextTime
        ? instantAt(next.day ?? day, nextTime, timeZone)
        : null;
    setIsFuture(!!instant && instant.getTime() > Date.now());
    setRequestKey(crypto.randomUUID());
    setError(null);
  };

  const record = async (event: React.FormEvent) => {
    event.preventDefault();
    if (occurredAt && occurredAt.getTime() > Date.now()) {
      setIsFuture(true);
      return;
    }
    try {
      const lead = await submit({
        requestKey,
        ...(occurredAt ? { occurredAt: occurredAt.toISOString() } : {}),
      });
      toast.success(t('done'));
      onRecorded(lead);
      onClose();
    } catch (err) {
      setError(errorMessage(err, t('failed')));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="lg:min-w-[520px]">
      <form onSubmit={record} className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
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
          <p className="text-sm leading-6 text-slate-600">{t('body')}</p>

          <fieldset>
            <legend className="mb-2 font-medium text-slate-700">{t('when')}</legend>
            <div className="grid max-w-sm grid-cols-2 gap-1 rounded-xl border border-line bg-slate-50 p-1">
              {(['now', 'earlier'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={mode === option}
                  onClick={() => {
                    setMode(option);
                    changed({ mode: option });
                  }}
                  className={cn(
                    'min-h-11 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    mode === option
                      ? 'bg-primary text-primary-ink'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  {t(option)}
                </button>
              ))}
            </div>
          </fieldset>

          {mode === 'earlier' && (
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <Calendar
                selectedDates={[day]}
                minSelectableDate={earliest}
                onSelectDates={(dates) => {
                  const picked = dates.at(-1) ?? day;
                  setDay(picked);
                  changed({ day: picked });
                }}
              />
              <div className="sm:w-40">
                <Input
                  type="time"
                  label={t('timeLabel')}
                  packageId={`${id}-time`}
                  value={time}
                  dir="ltr"
                  onChange={(event) => {
                    setTime(event.target.value);
                    changed({ time: event.target.value });
                  }}
                />
                {occurredAt && (
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    {leadTime.dateTime(occurredAt)}
                  </p>
                )}
              </div>
            </div>
          )}

          {isFuture && (
            <p role="alert" className="text-sm text-red-600">
              {t('futureTime')}
            </p>
          )}
        </div>

        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading || isFuture}>
              {isLoading ? t('submitting') : t('submit')}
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
