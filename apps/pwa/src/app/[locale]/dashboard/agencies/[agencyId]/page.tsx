'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconArrowLeft,
  IconArrowRight,
  IconRefresh,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useAgencyDetail } from '../agencies.api';
import {
  AgencyDetailsPanel,
  AgencyInstagramPanel,
  AgencyManagerPanel,
  AgencyMembersPanel,
  AgencyToursPanel,
} from '../agencies.component.profile';
import { AgencyStatusDecision } from '../agencies.component.status-decision';
import { AgencyWebsiteReview } from '../agencies.component.website-review';
import { AgencyReviewItem, reviewStatusMeta } from '../agencies.types';

/**
 * One agency, for staff. Replaces the review modal: the facts an operator needs
 * to decide (identity, team, tours, channels) sit beside the two decisions
 * rather than above them in a scrolling dialog.
 *
 * The start column says who the agency is; the end column holds what is decided
 * about it. On a phone they stack in that same order — read, then decide.
 */
export default function AgencyDetailPage() {
  // `useSearchParams` needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <AgencyDetailScreen />
    </Suspense>
  );
}

function AgencyDetailScreen() {
  const t = useTranslations('dashboard.agencies');
  const params = useParams<{ agencyId: string }>();
  const search = useSearchParams();
  const agencyId = Number(params.agencyId);
  const { data, error, isLoading, refresh, mutate } = useAgencyDetail(
    Number.isFinite(agencyId) ? agencyId : undefined,
  );

  // The list's filter and search, carried here on the link and handed back
  // unchanged, so returning lands on the list the operator was working through.
  const backHref = `/dashboard/agencies${search.size ? `?${search.toString()}` : ''}`;

  // A decision returns the updated row: show it at once, then re-read the rest
  // (tour counts and sync can move with an activation or a crawl setup).
  const applyUpdate = (agency: AgencyReviewItem) => {
    void mutate((current) => current && { ...current, agency }, {
      revalidate: true,
    });
  };

  const agency = data?.agency;

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.agencies.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-hidden">
          <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 grow">
                <Link
                  href={backHref}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-[13px] font-medium text-slate-500 outline-none transition-colors duration-200 ease-out hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <IconArrowRight aria-hidden className="size-4 ltr:hidden" />
                  <IconArrowLeft aria-hidden className="size-4 rtl:hidden" />
                  {t('detail.back')}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-bold text-slate-900 lg:text-2xl">
                    {agency?.name ?? t('detail.loadingTitle')}
                  </h1>
                  {agency && (
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                        reviewStatusMeta[agency.status].tone,
                      )}
                    >
                      {t(`statuses.${agency.status}`)}
                    </span>
                  )}
                </div>
                {agency && agency.status !== 'active' && (
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    {t('detail.activationHint')}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={refresh}
                className="min-h-11 gap-1.5"
              >
                <IconRefresh className="size-4" />
                {t('refresh')}
              </Button>
            </div>
          </header>

          <div className="grow overflow-auto">
            <DataView
              data={data}
              error={error}
              isLoading={isLoading}
              errorTitle={t('detail.dataError.title')}
              errorMessage={t('detail.dataError.message')}
              retryText={t('detail.dataError.retry')}
              onRetry={refresh}
            >
              {data && (
                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                  <div className="flex flex-col gap-4">
                    <AgencyDetailsPanel detail={data} />
                    <AgencyManagerPanel detail={data} onSaved={refresh} />
                    <AgencyToursPanel detail={data} />
                    <AgencyMembersPanel detail={data} />
                    <AgencyInstagramPanel detail={data} />
                  </div>
                  <div className="flex flex-col gap-4">
                    <AgencyStatusDecision
                      key={`status-${data.agency.id}`}
                      agency={data.agency}
                      onUpdated={applyUpdate}
                    />
                    <AgencyWebsiteReview
                      key={`website-${data.agency.id}`}
                      agency={data.agency}
                      websiteDeclinedAt={data.websiteDeclinedAt}
                      onUpdated={applyUpdate}
                      onConfigured={refresh}
                    />
                  </div>
                </div>
              )}
            </DataView>
          </div>
        </div>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
