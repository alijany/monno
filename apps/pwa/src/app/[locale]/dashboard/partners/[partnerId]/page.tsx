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
import { useFormatter, useTranslations } from 'next-intl';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { partnerStatusMeta } from '../../partner/partner.types';
import { usePartnerDetail } from '../partners.api';
import {
  PartnerActivityPanel,
  PartnerApplicantPanel,
  PartnerApplicationPanel,
  PartnerDecisionPanel,
} from '../partners.component.detail';
import { PartnerReviewItem } from '../partners.types';

/**
 * One sales partner, for staff. Replaces the review modal: who applied, what
 * they declared and what they have done since sit beside the decision.
 *
 * The start column says who the partner is; the end column holds the decision.
 * On a phone they stack in that order — read, then decide.
 */
export default function PartnerDetailPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.partners.roles}>
      <DashboardLayout>
        {/* `useSearchParams` needs a Suspense boundary in the App Router. */}
        <Suspense fallback={null}>
          <PartnerDetailScreen />
        </Suspense>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

/** Inside the guard, so nothing is requested for a reader it turns away. */
function PartnerDetailScreen() {
  const t = useTranslations('partner');
  const format = useFormatter();
  const params = useParams<{ partnerId: string }>();
  const search = useSearchParams();
  const partnerId = Number(params.partnerId);
  const { data, error, isLoading, refresh, mutate } = usePartnerDetail(
    Number.isFinite(partnerId) ? partnerId : undefined,
  );

  // The list's filter, search and page, carried here on the link and handed
  // back unchanged, so returning lands on the list the operator left.
  const backHref = `/dashboard/partners${search.size ? `?${search.toString()}` : ''}`;

  // A decision returns the updated row: show it at once, then re-read the
  // activity alongside it.
  const applyUpdate = (partner: PartnerReviewItem) => {
    void mutate((current) => current && { ...current, partner }, {
      revalidate: true,
    });
  };

  const partner = data?.partner;

  return (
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
              {t('admin.detail.back')}
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1
                dir="auto"
                className="truncate text-xl font-bold text-slate-900 lg:text-2xl"
              >
                {partner?.displayName ?? t('admin.detail.loadingTitle')}
              </h1>
              {partner && (
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                    partnerStatusMeta[partner.status].tone,
                  )}
                >
                  {t(`statuses.${partner.status}`)}
                </span>
              )}
            </div>
            {partner && (
              <p className="mt-1 text-[12px] text-slate-500">
                {t('admin.detail.appliedAt', {
                  date: format.dateTime(new Date(partner.appliedAt), 'full'),
                })}
              </p>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            className="min-h-11 gap-1.5"
          >
            <IconRefresh className="size-4" aria-hidden />
            {t('admin.refresh')}
          </Button>
        </div>
      </header>

      <div className="grow overflow-auto">
        <DataView
          data={data}
          error={error}
          isLoading={isLoading}
          errorTitle={t('admin.detail.dataError.title')}
          errorMessage={t('admin.detail.dataError.message')}
          retryText={t('admin.detail.dataError.retry')}
          onRetry={refresh}
        >
          {data && (
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
              <div className="flex flex-col gap-4">
                <PartnerApplicantPanel
                  partner={data.partner}
                  onOwnerSaved={refresh}
                />
                <PartnerActivityPanel detail={data} />
                <PartnerApplicationPanel partner={data.partner} />
              </div>
              <PartnerDecisionPanel
                key={`${data.partner.id}:${data.partner.reviewedAt ?? ''}`}
                partner={data.partner}
                onUpdated={applyUpdate}
              />
            </div>
          )}
        </DataView>
      </div>
    </div>
  );
}
