'use client';

import { Button } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { DataView } from '@/ui/molecules';
import { IconBug, IconExternalLink, IconX } from '@tabler/icons-react';
import { useCrawlJob } from './crawler.api';
import { CrawlDebugStep } from './crawler.types';
import { JobStatusPill } from './crawler.component.status-pill';

interface JobDebugModalProps {
  jobId?: number;
  isOpen: boolean;
  onClose: () => void;
}

const LEVEL_STYLES: Record<string, string> = {
  info: 'border-slate-200 bg-slate-50 text-slate-600',
  warn: 'border-amber-200 bg-amber-50 text-amber-700',
  error: 'border-rose-200 bg-rose-50 text-rose-700',
};

/** A single debug step: name + time, info, url, and screenshot (if captured). */
function DebugStepRow({ step, index }: { step: CrawlDebugStep; index: number }) {
  const level = step.level ?? 'info';
  return (
    <div className={`rounded-xl border p-3 ${LEVEL_STYLES[level]}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[12px] font-semibold">
          {String(index + 1).padStart(2, '0')} · {step.name}
        </span>
        <span className="text-[10px] opacity-70" dir="ltr">
          {new Date(step.at).toLocaleTimeString('fa-IR')}
        </span>
      </div>
      {step.info && <div className="mt-1 text-[12px]">{step.info}</div>}
      {step.url && (
        <a
          href={step.url}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="mt-1 block truncate text-[11px] text-sky-600 hover:underline"
        >
          {step.url}
        </a>
      )}
      {step.screenshotUrl && (
        <a href={step.screenshotUrl} target="_blank" rel="noreferrer">
          <img
            src={step.screenshotUrl}
            alt={step.name}
            loading="lazy"
            className="mt-2 w-full rounded-lg border border-black/5"
          />
        </a>
      )}
    </div>
  );
}

/** Inspect a debug-mode crawl: step-by-step trace with screenshots. */
export function JobDebugModal({ jobId, isOpen, onClose }: JobDebugModalProps) {
  const { data: job, error, isLoading, refresh } = useCrawlJob(
    isOpen ? jobId : undefined,
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="lg:min-w-[560px] lg:max-w-[640px] bg-white flex flex-col max-h-[85vh]"
    >
      <div className="flex items-center justify-between p-5 pb-3">
        <div className="flex items-center gap-2 font-bold text-lg text-slate-700">
          <IconBug className="size-5" />
          اشکال‌زدایی کراول {jobId ? `#${jobId}` : ''}
          {job && <JobStatusPill status={job.status} />}
        </div>
        <Button variant="outline" className="!px-2" onClick={onClose}>
          <IconX className="size-5" />
        </Button>
      </div>

      <div className="overflow-auto px-5 pb-5">
        {job?.error && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-600">
            {job.error}
          </div>
        )}
        <DataView
          data={job?.debug}
          error={error}
          isLoading={isLoading}
          className="flex flex-col gap-2"
          isEmpty={(d) => !d?.length}
          emptyMessage="برای این کراول گام اشکال‌زدایی ثبت نشده است (با حالت اشکال‌زدایی اجرا کنید)."
          onRetry={refresh}
          variant="inline"
        >
          {job?.debug?.map((step, i) => (
            <DebugStepRow key={`${step.name}-${i}`} step={step} index={i} />
          ))}
        </DataView>
      </div>

      {job?.debug?.some((s) => s.screenshotUrl) && (
        <div className="border-t border-slate-100 px-5 py-2 text-[11px] text-slate-400">
          <IconExternalLink className="inline size-3.5 ml-1" />
          برای دیدن اندازهٔ کامل، روی هر اسکرین‌شات کلیک کنید.
        </div>
      )}
    </Modal>
  );
}
