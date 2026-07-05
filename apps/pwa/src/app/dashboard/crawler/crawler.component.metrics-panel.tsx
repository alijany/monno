'use client';

import { DataView } from '@/ui/molecules';
import {
  IconCpu,
  IconDeviceDesktop,
  IconBrowser,
  IconStack2,
} from '@tabler/icons-react';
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
    <div className="rounded-xl bg-slate-50 p-3 flex flex-col gap-1">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
        {icon}
        <span>{label}</span>
      </div>
      <div className="font-bold text-slate-700 tabular-nums">
        {value}
        {unit ? <span className="text-[11px] font-normal text-slate-400 mr-1">{unit}</span> : null}
      </div>
      {hint ? <div className="text-[10px] text-slate-300">{hint}</div> : null}
    </div>
  );
}

const fmt = (n?: number, dash = '—') =>
  n == null || Number.isNaN(n) ? dash : String(n);

/**
 * Live crawler resource gauges for the capacity model: CPU cores (API +
 * browser), memory, active tabs, and per-tab overhead. Refreshes every 5s.
 * Per-tab/browser-cgroup values need cAdvisor; until then they read "—".
 */
export function MetricsPanel() {
  const { data, error, isLoading, refresh } = useCrawlerMetrics();

  return (
    <div className="p-4 rounded-2xl bg-white flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="font-semibold text-slate-600 text-sm">منابع کراولر</div>
        <div className="text-[11px] text-slate-300">بروزرسانی هر ۵ ثانیه</div>
      </div>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        className="grid grid-cols-2 lg:grid-cols-4 gap-2"
        onRetry={refresh}
        variant="inline"
      >
        {data ? <Gauges snapshot={data} /> : null}
      </DataView>
    </div>
  );
}

function Gauges({ snapshot }: { snapshot: MetricsSnapshot }) {
  const d: DerivedMetrics = snapshot.derived;
  const host = snapshot.host;
  const browserUp = snapshot.sample.browser.browserRunning;

  return (
    <>
      <Metric
        icon={<IconCpu className="size-3.5" />}
        label="پردازنده API"
        value={fmt(d.apiCpuCores)}
        unit={`از ${host.cpuCount} هسته`}
      />
      <Metric
        icon={<IconDeviceDesktop className="size-3.5" />}
        label="حافظه API"
        value={fmt(d.apiMemMb)}
        unit="MB"
        hint={`کل میزبان ${host.totalMemMb} MB`}
      />
      <Metric
        icon={<IconBrowser className="size-3.5" />}
        label="پردازنده مرورگر"
        value={fmt(d.browserCpuCores)}
        unit="هسته"
        hint={d.browserCpuCores == null ? 'نیازمند cAdvisor' : undefined}
      />
      <Metric
        icon={<IconStack2 className="size-3.5" />}
        label="تب‌های فعال"
        value={fmt(d.activeTabs ?? 0)}
        hint={browserUp ? undefined : 'مرورگر خاموش'}
      />
      <Metric
        icon={<IconDeviceDesktop className="size-3.5" />}
        label="حافظه مرورگر"
        value={fmt(d.browserMemMb)}
        unit="MB"
        hint={d.browserMemMb == null ? 'نیازمند cAdvisor' : undefined}
      />
      <Metric
        icon={<IconStack2 className="size-3.5" />}
        label="حافظه هر تب"
        value={fmt(d.memMbPerTab)}
        unit="MB"
        hint={d.memMbPerTab == null ? 'تخمینی' : 'تخمینی'}
      />
      <Metric
        icon={<IconCpu className="size-3.5" />}
        label="پردازنده هر تب"
        value={fmt(d.cpuCoresPerTab)}
        unit="هسته"
        hint={d.cpuCoresPerTab == null ? 'نیازمند cAdvisor' : undefined}
      />
      <Metric
        icon={<IconBrowser className="size-3.5" />}
        label="نشست‌های مرورگر"
        value={fmt(snapshot.sample.browser.activeSessions ?? 0)}
      />
    </>
  );
}
