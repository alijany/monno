'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { IconRefresh } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { usePartnersForReview } from './partners.api';
import { PartnerReviewList } from './partners.component.list';
import { PartnerReviewModal } from './partners.component.review-modal';
import {
  PARTNER_QUEUE_FILTERS,
  PARTNER_QUEUE_PAGE_SIZE,
  PartnerQueueFilter,
  PartnerReviewItem,
} from './partners.types';

/**
 * Sales-partner review (E10-1). Opens on the pending queue because deciding
 * is the job; the other filters are for finding a partner again to suspend
 * or reinstate.
 */
export default function PartnersReviewPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.partners.roles}>
      <DashboardLayout>
        <PartnersReview />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

/** Inside the guard, so nothing is requested for a reader it turns away. */
function PartnersReview() {
  const t = useTranslations('partner.admin');
  const format = useFormatter();
  const [filter, setFilter] = useState<PartnerQueueFilter>('pending');
  const [page, setPage] = useState(1);
  const [reviewing, setReviewing] = useState<PartnerReviewItem | null>(null);
  const { data, error, isLoading, refresh } = usePartnersForReview(
    filter,
    page,
  );

  const countFor = (item: PartnerQueueFilter) =>
    data
      ? item === 'all'
        ? Object.values(data.counts).reduce((sum, count) => sum + count, 0)
        : data.counts[item]
      : undefined;

  return (
    <>
      <div className="flex grow flex-col gap-4 overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-4 lg:p-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
              {t('title')}
            </h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t('intro')}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            className="gap-1.5"
          >
            <IconRefresh className="size-4" aria-hidden />
            {t('refresh')}
          </Button>
        </header>

        <div
          role="group"
          aria-label={t('title')}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2"
        >
          {PARTNER_QUEUE_FILTERS.map((item) => {
            const count = countFor(item);
            const selected = filter === item;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setFilter(item);
                  setPage(1);
                }}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                  selected
                    ? 'bg-primary text-primary-ink'
                    : 'text-slate-600 hover:bg-canvas',
                )}
              >
                {t(`filters.${item}`)}
                {count !== undefined && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px]',
                      selected ? 'bg-white/60' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {format.number(count)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grow overflow-auto">
          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            isEmpty={(loaded) => !loaded?.items.length}
            errorTitle={t('errorTitle')}
            emptyMessage={
              filter === 'pending' ? t('empty.pending') : t('empty.other')
            }
            onRetry={refresh}
          >
            {data?.items && (
              <PartnerReviewList
                partners={data.items}
                onReview={setReviewing}
              />
            )}
            {data && data.total > PARTNER_QUEUE_PAGE_SIZE && (
              <Pagination
                className="mt-4"
                itemPerPage={PARTNER_QUEUE_PAGE_SIZE}
                page={page}
                totalCount={data.total}
                onNavigate={(next) => {
                  setPage(next);
                  return '#';
                }}
              />
            )}
          </DataView>
        </div>
      </div>

      <PartnerReviewModal
        key={reviewing?.id ?? 'closed'}
        partner={reviewing}
        onClose={() => setReviewing(null)}
        onChanged={refresh}
      />
    </>
  );
}
