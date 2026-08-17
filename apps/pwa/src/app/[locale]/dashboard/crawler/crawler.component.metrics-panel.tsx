'use client';

import { DataView } from '@/ui/molecules';
import {
  IconBrowser,
  IconCpu,
  IconDeviceDesktop,
  IconStack2,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useCrawlerMetrics } from './crawler.api';
import { DerivedMetrics, MetricsSnapshot } from './crawler.types';

/** One labelled gauge tile. `hint` clarifies estimated/unavailable values. */
function Metric({
  icon,
  label,
  value,
  unit,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit?: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-slate-50 p-3">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
        {icon}
        <span>{label}</span>
      </div>
      <div className="font-bold tabular-nums text-slate-900">
        {value}
        {unit ? (
          <span className="ms-1 text-[11px] font-normal text-slate-500">
            {unit}
          </span>
        ) : null}
      </div>
      {hint ? <div className="text-[10px] text-slate-400">{hint}</div> : null}
    </div>
  );
}

/**
 * Live crawler resource gauges for the capacity model: CPU cores (API +
 * browser), memory, active tabs, and per-tab overhead. Refreshes every 5s.
 * Per-tab/browser-cgroup values need cAdvisor; until then they read "—".
 */
export function MetricsPanel() {
  const t = useTranslations('dashboard.crawler.metrics');
  const { data, error, isLoading, refresh } = useCrawlerMetrics();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-700">{t('title')}</h2>
        <p className="text-[11px] text-slate-400">{t('refreshNote')}</p>
      </div>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        className="grid grid-cols-2 gap-2 lg:grid-cols-4"
        errorTitle={t('dataError.title')}
        errorMessage={t('dataError.message')}
        retryText={t('dataError.retry')}
        onRetry={refresh}
      >
        {data ? <Gauges snapshot={data} /> : null}
      </DataView>
    </div>
  );
}

function Gauges({ snapshot }: { snapshot: MetricsSnapshot }) {
  const t = useTranslations('dashboard.crawler.metrics');
  const format = useFormatter();
  const d: DerivedMetrics = snapshot.derived;
  const host = snapshot.host;
  const browserUp = snapshot.sample.browser.browserRunning;

  /** An absent gauge stays absent — "—" is a fact, not a zero. */
  const fmt = (n?: number) =>
    n == null || Number.isNaN(n) ? '—' : format.number(n);

  return (
    <>
      <Metric
        icon={<IconCpu className="size-3.5" />}
        label={t('apiCpu')}
        value={fmt(d.apiCpuCores)}
        unit={t('ofCores', { count: format.number(host.cpuCount) })}
      />
      <Metric
        icon={<IconDeviceDesktop className="size-3.5" />}
        label={t('apiMemory')}
        value={fmt(d.apiMemMb)}
        unit="MB"
        hint={t('hostTotal', { mb: format.number(host.totalMemMb) })}
      />
      <Metric
        icon={<IconBrowser className="size-3.5" />}
        label={t('browserCpu')}
        value={fmt(d.browserCpuCores)}
        unit={t('cores')}
        hint={d.browserCpuCores == null ? t('needsCadvisor') : undefined}
      />
      <Metric
        icon={<IconStack2 className="size-3.5" />}
        label={t('activeTabs')}
        value={fmt(d.activeTabs ?? 0)}
        hint={browserUp ? undefined : t('browserOff')}
      />
      <Metric
        icon={<IconDeviceDesktop className="size-3.5" />}
        label={t('browserMemory')}
        value={fmt(d.browserMemMb)}
        unit="MB"
        hint={d.browserMemMb == null ? t('needsCadvisor') : undefined}
      />
      <Metric
        icon={<IconStack2 className="size-3.5" />}
        label={t('memoryPerTab')}
        value={fmt(d.memMbPerTab)}
        unit="MB"
        hint={t('estimated')}
      />
      <Metric
        icon={<IconCpu className="size-3.5" />}
        label={t('cpuPerTab')}
        value={fmt(d.cpuCoresPerTab)}
        unit={t('cores')}
        hint={d.cpuCoresPerTab == null ? t('needsCadvisor') : undefined}
      />
      <Metric
        icon={<IconBrowser className="size-3.5" />}
        label={t('browserSessions')}
        value={fmt(snapshot.sample.browser.activeSessions ?? 0)}
      />
    </>
  );
}
