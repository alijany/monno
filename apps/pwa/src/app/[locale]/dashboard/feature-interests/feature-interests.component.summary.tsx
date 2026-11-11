'use client';

import { DataView } from '@/ui/molecules';
import { useFormatter, useTranslations } from 'next-intl';
import { useFeatureInterestSummary } from './feature-interests.api';
import { FeatureInterestSummary } from './feature-interests.types';

/**
 * The current evidence snapshot. Every number is a distinct agency; the
 * cross-feature line is counted over agencies, never by adding the rows.
 * Self-reported requests only — not observed volume, payment or approval.
 */
export function FeatureInterestSummaryPanel({
  summary,
}: {
  summary: ReturnType<typeof useFeatureInterestSummary>;
}) {
  const t = useTranslations('dashboard.featureInterests.summary');

  return (
    <section
      aria-labelledby="feature-interest-summary"
      className="rounded-2xl border border-line bg-white p-4 lg:p-5"
    >
      <h2 id="feature-interest-summary" className="font-semibold text-slate-900">
        {t('title')}
      </h2>
      <DataView
        data={summary.data}
        error={summary.error}
        isLoading={summary.isLoading}
        onRetry={summary.refresh}
        errorMessage={t('loadError')}
        variant="inline"
      >
        {summary.data && <SummaryBody data={summary.data} />}
      </DataView>
    </section>
  );
}

function SummaryBody({ data }: { data: FeatureInterestSummary }) {
  const t = useTranslations('dashboard.featureInterests');
  const format = useFormatter();
  const n = (value: number) => format.number(value);
  const denominator = data.agencies.active;

  return (
    <>
      <p className="mt-1 text-[12px] text-slate-500">
        {t('summary.denominator', {
          active: n(data.agencies.active),
          pending: n(data.agencies.pending),
          suspended: n(data.agencies.suspended),
          time: format.dateTime(new Date(data.generatedAt), 'time'),
        })}
      </p>

      <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
        <p className="font-medium">
          {t('summary.overall', {
            count: n(data.overall.activeRequested),
            total: n(denominator),
          })}
        </p>
        <p className="mt-1 text-[12px] text-slate-500">
          {t('summary.overallPilot', {
            count: n(data.overall.activePilotInterested),
          })}
          <span aria-hidden> · </span>
          {t('summary.nonActive', {
            pending: n(data.overall.nonActive.pending),
            suspended: n(data.overall.nonActive.suspended),
          })}
        </p>
      </div>

      <ul className="mt-3 grid gap-3 lg:grid-cols-3">
        {data.features.map(({ feature, active, nonActive }) => (
          <li
            key={feature}
            className="rounded-xl border border-line p-3.5 text-sm"
          >
            <h3 className="font-semibold text-slate-900">
              {t(`features.${feature}`)}
            </h3>
            <p className="mt-1 text-slate-700">
              {t('summary.requested', {
                count: n(active.requested),
                total: n(denominator),
              })}
            </p>
            <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[12px] text-slate-600">
              <Row label={t('summary.pilotInterested')} value={n(active.pilot.interested)} />
              <Row label={t('summary.pilotNotNow')} value={n(active.pilot.not_now)} />
              <Row label={t('summary.pilotUnknown')} value={n(active.pilot.unspecified)} />
              <Row
                label={t('summary.problemCoverage')}
                value={t('summary.ofRequested', {
                  count: n(active.withProblem),
                  total: n(active.requested),
                })}
              />
              <Row
                label={t('summary.workloadCoverage')}
                value={t('summary.ofRequested', {
                  count: n(active.withWorkload),
                  total: n(active.requested),
                })}
              />
              <Row label={t('followUp.new')} value={n(active.followUp.new)} />
              <Row label={t('followUp.contacted')} value={n(active.followUp.contacted)} />
              <Row label={t('followUp.closed')} value={n(active.followUp.closed)} />
              <Row label={t('summary.withdrawn')} value={n(active.withdrawn)} />
            </dl>
            <p className="mt-2 border-t border-line pt-2 text-[12px] text-slate-500">
              {t('summary.nonActive', {
                pending: n(nonActive.pending),
                suspended: n(nonActive.suspended),
              })}
            </p>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-[12px] leading-5 text-slate-500">
        {t('summary.caveat')}
      </p>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="text-end font-medium text-slate-700">{value}</dd>
    </>
  );
}
