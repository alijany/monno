'use client';

import { DataView } from '@/ui/molecules';
import { IconBug } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCrawlJobs } from './crawler.api';
import { JobDebugModal } from './crawler.component.job-debug-modal';
import { JobStatusPill } from './crawler.component.status-pill';

/** Recent crawl jobs across all targets (latest first). */
export function JobList() {
  const t = useTranslations('dashboard.crawler.jobs');
  const format = useFormatter();
  const { data, error, isLoading, refresh } = useCrawlJobs();
  const [debugJobId, setDebugJobId] = useState<number | undefined>();

  return (
    <>
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        className="divide-y divide-line overflow-hidden rounded-2xl border border-line"
        isEmpty={(d) => !d?.items.length}
        emptyMessage={t('empty')}
        errorTitle={t('dataError.title')}
        errorMessage={t('dataError.message')}
        retryText={t('dataError.retry')}
        onRetry={refresh}
      >
        {data?.items?.map((job) => {
          const hasDebug = !!job.debug?.length;
          return (
            <button
              key={job.id}
              type="button"
              onClick={() => hasDebug && setDebugJobId(job.id)}
              disabled={!hasDebug}
              title={hasDebug ? t('openDebug') : undefined}
              className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-3 p-4 text-start text-[12px] ${
                hasDebug ? 'cursor-pointer hover:bg-canvas' : 'cursor-default'
              }`}
            >
              <span className="flex min-w-0 flex-col">
                <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                  {job.target?.name}
                  {hasDebug && (
                    <IconBug className="size-3.5 shrink-0 text-slate-400" />
                  )}
                </span>
                <span className="text-slate-500">
                  {format.dateTime(new Date(job.created_at), 'stamp')}
                </span>
              </span>
              <span className="flex items-center gap-3">
                {job.stats && (
                  <span className="text-slate-500">
                    {t('stats', {
                      found: format.number(job.stats.found ?? 0),
                      created: format.number(job.stats.created ?? 0),
                    })}
                  </span>
                )}
                <JobStatusPill status={job.status} />
              </span>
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
