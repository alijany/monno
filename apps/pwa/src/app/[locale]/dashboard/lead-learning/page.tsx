'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  LeadReportBody,
  LeadReportFilters,
  useLeadReportRange,
} from '../leads/leads.component.report';
import { selectClassName } from '../leads/leads.component.form-modal';
import { useAdminLeadReport } from '../leads/leads.report.api';
import { LeadReport } from '../leads/leads.report.types';
import { LeadCaptureMethod } from '../leads/leads.types';
import { useAgencies } from '../tours/tours.api';

/**
 * The platform's learning report (docs/engine/e2-engagement-agent.md
 * §First-launch measurement). The same aggregate the agencies see, across
 * agencies or for one. Structural counts and agency-authored labels only:
 * nothing here opens a person, a request message or a note.
 */
export default function LeadLearningPage() {
  const t = useTranslations('dashboard.leadLearning');
  const tReport = useTranslations('dashboard.leads.report');
  const { period, range, setPreset, setCustom, timeZone } = useLeadReportRange();
  const [agencyId, setAgencyId] = useState<number | undefined>();
  const [captureMethod, setCaptureMethod] = useState<LeadCaptureMethod | ''>('');
  const [source, setSource] = useState('');
  const agencies = useAgencies();

  const { data, error, isLoading, isValidating, refresh } = useAdminLeadReport({
    ...range,
    agencyId,
    captureMethod: captureMethod || undefined,
    // Labels are one agency's own words, so they filter only inside one.
    source: agencyId ? source || undefined : undefined,
  });

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.leadLearning.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
          </header>

          <LeadReportFilters
            period={period}
            range={range}
            timeZone={timeZone}
            onPreset={setPreset}
            onCustom={setCustom}
            captureMethod={captureMethod}
            onCaptureMethod={setCaptureMethod}
            source={agencyId ? source : ''}
            onSource={setSource}
            sourceOptions={agencyId ? data?.sourceOptions ?? [] : null}
            sourceDisabledHint={t('sourceNeedsAgency')}
            leading={
              <label>
                <span className="sr-only">{t('agencyLabel')}</span>
                <select
                  value={agencyId ?? ''}
                  onChange={(event) => {
                    setAgencyId(event.target.value ? Number(event.target.value) : undefined);
                    setSource('');
                  }}
                  className={selectClassName}
                >
                  <option value="">{t('allAgencies')}</option>
                  {agencies.data?.items.map((agency) => (
                    <option key={agency.id} value={agency.id}>
                      {agency.name}
                    </option>
                  ))}
                </select>
              </label>
            }
          />

          <DataView
            data={data}
            error={error}
            isLoading={isLoading && !data}
            onRetry={refresh}
            errorMessage={tReport('loadError')}
            className={cn(
              'transition-opacity duration-200 ease-out',
              isValidating && data && 'opacity-60',
            )}
          >
            {data && (
              <div className="flex flex-col gap-4">
                {!data.filters.agencyId && (
                  <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-600">
                    {t('labelsNeedAgency')}
                  </p>
                )}
                <LeadReportBody report={data} drillDown={false} />
                {data.agencies && <AgencyRows report={data} />}
              </div>
            )}
          </DataView>
        </div>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

/** One row per agency with any evidence; the same counts as its own report. */
function AgencyRows({ report }: { report: LeadReport }) {
  const t = useTranslations('dashboard.leadLearning.agencies');
  const tReport = useTranslations('dashboard.leads.report');
  const format = useFormatter();
  const rows = report.agencies ?? [];
  const value = (count: number | null | undefined) =>
    count === null || count === undefined ? '—' : format.number(count);

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-500">{t('note')}</p>
      {rows.length === 0 ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
          {t('empty')}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
          {rows.map((row) => (
            <li key={row.agencyId} className="p-3 lg:p-4">
              <p className="truncate font-semibold text-slate-900">
                <bdi>{row.agencyName || `#${row.agencyId}`}</bdi>
              </p>
              <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px] text-slate-500 sm:grid-cols-4">
                {(
                  [
                    ['submitted', row.requests?.submitted],
                    ['accepted', row.requests?.accepted],
                    ['rejected', row.requests?.rejected],
                    ['manual', row.creations?.manual],
                    ['travelerRequest', row.creations?.travelerRequest],
                    ['responses', row.responsesRecorded],
                    ['pending', row.current.pendingRequests],
                    ['open', row.current.openLeads],
                    ['overdue', row.current.overdue],
                    ['unassigned', row.current.unassigned],
                  ] as const
                ).map(([key, count]) => (
                  <div key={key} className="flex items-baseline justify-between gap-2">
                    <dt>{t(`columns.${key}`)}</dt>
                    <dd className="font-semibold tabular-nums text-slate-800">
                      {value(count)}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[12px] leading-5 text-slate-500">{tReport('unavailableLegend')}</p>
    </section>
  );
}
