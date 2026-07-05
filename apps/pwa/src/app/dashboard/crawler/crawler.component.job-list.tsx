'use client';

import { DataView } from '@/ui/molecules';
import { IconBug } from '@tabler/icons-react';
import { useState } from 'react';
import { useCrawlJobs } from './crawler.api';
import { JobDebugModal } from './crawler.component.job-debug-modal';
import { JobStatusPill } from './crawler.component.status-pill';

const JOB_TYPE_LABEL: Record<string, string> = {
  full_scan: 'اسکن کامل',
  incremental: 'افزایشی',
  single_ad: 'تک‌آگهی',
};

/** Recent crawl jobs across all targets (latest first). */
export function JobList() {
  const { data, error, isLoading, refresh } = useCrawlJobs();
  const [debugJobId, setDebugJobId] = useState<number | undefined>();

  return (
    <>
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        className="flex flex-col gap-2"
        isEmpty={(d) => !d?.items.length}
        emptyMessage="هنوز کراولی اجرا نشده است."
        onRetry={refresh}
        variant="inline"
      >
        {data?.items?.map((job) => {
          const hasDebug = !!job.debug?.length;
          return (
            <button
              key={job.id}
              type="button"
              onClick={() => hasDebug && setDebugJobId(job.id)}
              disabled={!hasDebug}
              className={`flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2 text-right text-[12px] ${
                hasDebug
                  ? 'cursor-pointer hover:border-slate-300 hover:bg-slate-50'
                  : 'cursor-default'
              }`}
            >
              <div className="flex flex-col">
                <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                  {job.target?.name} · {JOB_TYPE_LABEL[job.type] ?? job.type}
                  {hasDebug && <IconBug className="size-3.5 text-slate-400" />}
                </span>
                <span className="text-slate-400">
                  {new Date(job.created_at).toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {job.stats && (
                  <span className="text-slate-400">
                    {job.stats.found ?? 0} یافت / {job.stats.created ?? 0} جدید
                  </span>
                )}
                <JobStatusPill status={job.status} />
              </div>
            </button>
          );
        })}
      </DataView>

      <JobDebugModal
        jobId={debugJobId}
        isOpen={debugJobId != null}
        onClose={() => setDebugJobId(undefined)}
      />
    </>
  );
}
