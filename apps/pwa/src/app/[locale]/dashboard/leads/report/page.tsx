'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useMyAgency } from '../../agency/agency.api';
import {
  LeadReportBody,
  LeadReportFilters,
  useLeadReportRange,
} from '../leads.component.report';
import { LeadWorkspaceTabs } from '../leads.component.tabs';
import { useLeadReport } from '../leads.report.api';
import { LeadCaptureMethod } from '../leads.types';

/**
 * The agency's own report: what arrived, what the team decided and recorded,
 * and what is waiting now. Counts only — every drill-down opens the
 * workspace lists the member can already see.
 */
export default function LeadReportPage() {
  const t = useTranslations('dashboard.leads.report');
  const tLeads = useTranslations('dashboard.leads');
  const { data: agency, isLoading: agencyLoading } = useMyAgency();
  const hasAgency = !!agency?.membership;
  const { period, range, setPreset, setCustom, timeZone } = useLeadReportRange();
  const [captureMethod, setCaptureMethod] = useState<LeadCaptureMethod | ''>('');
  const [source, setSource] = useState('');

  const { data, error, isLoading, isValidating, refresh } = useLeadReport(
    {
      ...range,
      captureMethod: captureMethod || undefined,
      source: source || undefined,
    },
    hasAgency,
  );

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <header className="rounded-2xl border border-line bg-white p-4 pb-0 lg:p-5 lg:pb-0">
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
              {tLeads('title')}
            </h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
            <div className="mt-3">
              <LeadWorkspaceTabs enabled={hasAgency} />
            </div>
          </header>

          {!agencyLoading && !hasAgency ? (
            <section className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
              <p className="text-sm leading-6 text-slate-600">{tLeads('noAgency')}</p>
              <Link href="/dashboard/agency" className="mt-4 inline-block">
                <Button size="sm">{tLeads('noAgencyAction')}</Button>
              </Link>
            </section>
          ) : (
            <>
              <LeadReportFilters
                period={period}
                range={range}
                timeZone={timeZone}
                onPreset={setPreset}
                onCustom={setCustom}
                captureMethod={captureMethod}
                onCaptureMethod={setCaptureMethod}
                source={source}
                onSource={setSource}
                sourceOptions={data?.sourceOptions ?? []}
              />
              <DataView
                data={data}
                error={error}
                isLoading={(isLoading || agencyLoading) && !data}
                onRetry={refresh}
                errorMessage={t('loadError')}
                className={cn(
                  'transition-opacity duration-200 ease-out',
                  isValidating && data && 'opacity-60',
                )}
              >
                {data && <LeadReportBody report={data} drillDown />}
              </DataView>
            </>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
