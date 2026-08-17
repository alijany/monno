'use client';

import { Button } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { DataView } from '@/ui/molecules';
import { IconBug, IconExternalLink, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useCrawlJob } from './crawler.api';
import { JobStatusPill } from './crawler.component.status-pill';
import { CrawlDebugStep } from './crawler.types';

interface JobDebugModalProps {
  jobId?: number;
  isOpen: boolean;
  onClose: () => void;
}

const LEVEL_STYLES: Record<string, string> = {
  info: 'border-line bg-slate-50 text-slate-600',
  warn: 'border-amber-100 bg-amber-50 text-amber-700',
  error: 'border-red-100 bg-red-50 text-red-700',
};

/** A single debug step: name + time, info, url, and screenshot (if captured). */
function DebugStepRow({ step, index }: { step: CrawlDebugStep; index: number }) {
  const t = useTranslations('dashboard.crawler.debug');
  const format = useFormatter();
  const level = step.level ?? 'info';

  return (
    <div className={`rounded-xl border p-3 ${LEVEL_STYLES[level]}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[12px] font-semibold">
          {String(index + 1).padStart(2, '0')} · {step.name}
        </span>
        <span className="text-[10px] opacity-70" dir="ltr">
          {format.dateTime(new Date(step.at), 'short')}
        </span>
      </div>
      {step.info && <p className="mt-1 text-[12px]">{step.info}</p>}
      {step.url && (
        <a
          href={step.url}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="mt-1 block truncate text-[11px] text-primary-700 hover:underline"
        >
          {step.url}
        </a>
      )}
      {step.screenshotUrl && (
        <a href={step.screenshotUrl} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={step.screenshotUrl}
            alt={t('screenshotAlt', { step: step.name })}
            loading="lazy"
            className="mt-2 w-full rounded-lg border border-line"
          />
        </a>
      )}
    </div>
  );
}

/** Inspect a debug-mode crawl: step-by-step trace with screenshots. */
export function JobDebugModal({ jobId, isOpen, onClose }: JobDebugModalProps) {
  const t = useTranslations('dashboard.crawler.debug');
  const format = useFormatter();
  const {
    data: job,
    error,
    isLoading,
    refresh,
  } = useCrawlJob(isOpen ? jobId : undefined);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="flex max-h-[85vh] flex-col bg-white lg:min-w-[560px] lg:max-w-[640px]"
    >
      <div className="flex items-start justify-between gap-3 p-5 pb-3">
        <h2 className="flex min-w-0 flex-wrap items-center gap-2 text-lg font-bold text-slate-800">
          <IconBug className="size-5 shrink-0" />
          {jobId
            ? t('titleWithJob', { jobId: format.number(jobId) })
            : t('title')}
          {job && <JobStatusPill status={job.status} />}
        </h2>
        <Button variant="outline" className="!px-2" onClick={onClose}>
          <IconX className="size-5" />
        </Button>
      </div>

      <div className="overflow-auto px-5 pb-5">
        {job?.error && (
          <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-[12px] leading-6 text-red-700">
            {job.error}
          </p>
        )}
        <DataView
          data={job?.debug}
          error={error}
          isLoading={isLoading}
          className="flex flex-col gap-2"
          isEmpty={(d) => !d?.length}
          emptyMessage={t('empty')}
          errorTitle={t('dataError.title')}
          errorMessage={t('dataError.message')}
          retryText={t('dataError.retry')}
          onRetry={refresh}
          variant="inline"
        >
          {job?.debug?.map((step, i) => (
            <DebugStepRow key={`${step.name}-${i}`} step={step} index={i} />
          ))}
        </DataView>
      </div>

      {job?.debug?.some((s) => s.screenshotUrl) && (
        <p className="flex items-center gap-1.5 border-t border-line px-5 py-2 text-[11px] text-slate-500">
          <IconExternalLink className="size-3.5 shrink-0" />
          {t('screenshotHint')}
        </p>
      )}
    </Modal>
  );
}
