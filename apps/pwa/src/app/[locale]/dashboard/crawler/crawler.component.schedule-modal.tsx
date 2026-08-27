'use client';

import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { ToggleSwitch } from '@/ui/atoms/ui.toggleSwitch';
import { IconClockPlay, IconTrash, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import {
  useDeleteSchedule,
  useRunSchedule,
  useSchedule,
  useUpsertSchedule,
} from './crawler.api';
import { CrawlTarget } from './crawler.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

interface ScheduleModalProps {
  target: CrawlTarget;
  isOpen: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

/** Cron values are the same in both locales; only their names are translated. */
const CRON_PRESETS = [
  { key: 'hourly', value: '0 * * * *' },
  { key: 'sixHourly', value: '0 */6 * * *' },
  { key: 'daily', value: '0 3 * * *' },
  { key: 'weekly', value: '0 2 * * 6' },
] as const;

/** Admin schedule manager for one target: cron, politeness, run-now, delete. */
export function ScheduleModal({
  target,
  isOpen,
  onClose,
  onChanged,
}: ScheduleModalProps) {
  const t = useTranslations('dashboard.crawler.schedule');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const { data, refresh } = useSchedule(isOpen ? target.id : undefined);
  const upsert = useUpsertSchedule(target.id);
  const runNow = useRunSchedule(target.id);
  const remove = useDeleteSchedule(target.id);

  const [enabled, setEnabled] = useState(false);
  const [cron, setCron] = useState('0 */6 * * *');
  const [timezone, setTimezone] = useState('Asia/Tehran');
  const [maxScrolls, setMaxScrolls] = useState('');
  const [crawlDelayMs, setCrawlDelayMs] = useState('');
  const [hint, setHint] = useState<string | undefined>();

  // Hydrate the form from the loaded schedule (once per open / data change).
  useEffect(() => {
    if (!isOpen) return;
    setHint(undefined);
    if (data) {
      setEnabled(data.enabled);
      setCron(data.cron);
      setTimezone(data.timezone);
      setMaxScrolls(data.maxScrolls != null ? String(data.maxScrolls) : '');
      setCrawlDelayMs(
        data.crawlDelayMs != null ? String(data.crawlDelayMs) : '',
      );
    }
  }, [isOpen, data]);

  const fmtDate = (iso?: string) =>
    iso ? format.dateTime(new Date(iso), 'stamp') : '—';

  const save = async () => {
    setHint(undefined);
    try {
      await upsert.submit({
        cron: cron.trim(),
        timezone: timezone.trim() || 'UTC',
        maxScrolls: maxScrolls ? Number(maxScrolls) : undefined,
        crawlDelayMs: crawlDelayMs ? Number(crawlDelayMs) : undefined,
        enabled,
      });
      setHint(t('saved'));
      refresh();
      onChanged?.();
    } catch (err) {
      setHint(errorMessage(err, t('errors.save')));
    }
  };

  const handleRun = async () => {
    setHint(undefined);
    try {
      const res = await runNow.submit(undefined);
      setHint(t('queued', { jobId: format.number(Number(res.jobId)) }));
      onChanged?.();
    } catch (err) {
      setHint(errorMessage(err, t('errors.run')));
    }
  };

  const handleDelete = async () => {
    setHint(undefined);
    try {
      await remove.submit(undefined);
      setHint(t('deleted'));
      setEnabled(false);
      refresh();
      onChanged?.();
    } catch (err) {
      setHint(errorMessage(err, t('errors.delete')));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="flex flex-col overflow-hidden bg-white lg:min-w-[520px]"
    >
      <div className="flex max-h-[85vh] flex-col gap-4 overflow-auto p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 text-lg font-bold text-slate-800">
            {t('title', { name: target.name })}
          </h2>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-5" />
          </Button>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-700">
              {t('enabledLabel')}
            </p>
            <p className="text-[11px] leading-5 text-slate-500">
              {t('enabledHint')}
            </p>
          </div>
          <ToggleSwitch
            checked={enabled}
            onChange={setEnabled}
            aria-label={t('enabledLabel')}
          />
        </div>

        <div className="space-y-1">
          <Input
            label={t('cronLabel')}
            value={cron}
            onChange={(e) => setCron(e.target.value)}
            placeholder="0 */6 * * *"
            dir="ltr"
            className="ltr:text-left"
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {CRON_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => setCron(preset.value)}
                className="rounded-full border border-line px-2.5 py-1 text-[11px] text-slate-600 hover:bg-canvas"
              >
                {t(`presets.${preset.key}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={t('timezoneLabel')}
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            placeholder="Asia/Tehran"
            dir="ltr"
            className="ltr:text-left"
          />
          <Input
            label={t('maxScrollsLabel')}
            type="number"
            value={maxScrolls}
            onChange={(e) => setMaxScrolls(e.target.value)}
            placeholder={t('defaultPlaceholder')}
            min={1}
            max={50}
          />
          <Input
            label={t('crawlDelayLabel')}
            type="number"
            value={crawlDelayMs}
            onChange={(e) => setCrawlDelayMs(e.target.value)}
            placeholder={t('defaultPlaceholder')}
            min={0}
          />
        </div>

        <dl className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 px-4 py-3 text-[11px] text-slate-600 sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-slate-400">{t('nextRun')}</dt>
            <dd>{data?.enabled ? fmtDate(data?.nextRunAt) : '—'}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-slate-400">{t('lastRun')}</dt>
            <dd>{fmtDate(data?.lastRunAt)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-slate-400">{t('lastJob')}</dt>
            <dd>
              {data?.lastJobId
                ? t('jobRef', { jobId: format.number(data.lastJobId) })
                : '—'}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={save}
            disabled={upsert.isLoading || !cron.trim()}
            className="min-h-11"
          >
            {upsert.isLoading ? t('saving') : t('save')}
          </Button>
          <Button
            variant="outline"
            onClick={handleRun}
            disabled={runNow.isLoading}
            className="min-h-11 gap-1.5"
          >
            <IconClockPlay className="size-4" />
            {t('runNow')}
          </Button>
          {data && (
            <Button
              variant="ghost"
              onClick={handleDelete}
              disabled={remove.isLoading}
              className="min-h-11 gap-1.5 text-red-600 hover:text-red-700"
            >
              <IconTrash className="size-4" />
              {t('delete')}
            </Button>
          )}
        </div>

        {hint && <p className="text-[12px] text-slate-500">{hint}</p>}
      </div>
    </Modal>
  );
}
