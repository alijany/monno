'use client';

import { Button, Input, ToggleSwitch } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconBug, IconPlayerPlay, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useEnqueueJob } from './crawler.api';
import { CrawlTarget } from './crawler.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

interface RunCrawlModalProps {
  target: CrawlTarget;
  isOpen: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

/**
 * Configure and start a one-off crawl job: scroll depth, the delay between
 * actions, and an optional debug trace. Maps to
 * `POST /crawler/targets/:id/jobs` ({ params: { maxScrolls, crawlDelayMs, debug } }).
 */
export function RunCrawlModal({
  target,
  isOpen,
  onClose,
  onChanged,
}: RunCrawlModalProps) {
  const t = useTranslations('dashboard.crawler.run');
  const errorMessage = useApiErrorMessage();
  const enqueue = useEnqueueJob(target.id);

  const [maxScrolls, setMaxScrolls] = useState('25');
  const [crawlDelayMs, setCrawlDelayMs] = useState('');
  const [debug, setDebug] = useState(false);
  const [hint, setHint] = useState<string | undefined>();

  useEffect(() => {
    if (isOpen) setHint(undefined);
  }, [isOpen]);

  const run = async () => {
    setHint(undefined);
    try {
      await enqueue.submit({
        params: {
          maxScrolls: Number(maxScrolls) || 25,
          ...(crawlDelayMs ? { crawlDelayMs: Number(crawlDelayMs) } : {}),
          ...(debug ? { debug: true } : {}),
        },
      });
      setHint(t('queued'));
      onChanged?.();
      onClose();
    } catch (err) {
      setHint(errorMessage(err, t('errors.run')));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="bg-white lg:min-w-[480px]"
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 text-lg font-bold text-slate-800">
            {t('title', { name: target.name })}
          </h2>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-5" />
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={t('maxScrollsLabel')}
            type="number"
            value={maxScrolls}
            onChange={(e) => setMaxScrolls(e.target.value)}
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

        <p className="text-[11px] leading-5 text-slate-500">{t('paramsHint')}</p>

        <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <div className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1.5 font-medium text-slate-700">
              <IconBug className="size-4 shrink-0" />
              {t('debugLabel')}
            </span>
            <span className="mt-0.5 text-[11px] leading-5 text-slate-500">
              {t('debugHint')}
            </span>
          </div>
          <ToggleSwitch
            checked={debug}
            onChange={setDebug}
            aria-label={t('debugLabel')}
          />
        </div>

        <Button
          onClick={run}
          disabled={enqueue.isLoading}
          className="min-h-11 gap-1.5"
        >
          <IconPlayerPlay className="size-4" />
          {enqueue.isLoading ? t('queueing') : t('action')}
        </Button>

        {hint && <p className="text-[12px] text-slate-500">{hint}</p>}
      </div>
    </Modal>
  );
}
