'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconRefresh } from '@tabler/icons-react';
import { Fragment, useState } from 'react';
import { useAgenciesForReview } from './agencies.api';
import { AgencyReviewList } from './agencies.component.list';
import { AgencyReviewModal } from './agencies.component.review-modal';
import {
  AgencyReviewItem,
  QUEUE_FILTERS,
  QueueFilter,
} from './agencies.types';

/**
 * Agency review & activation (E4-9). Activation gates public listing
 * (docs/engine/e7-public-site.md §2) and until now existed only as an admin REST
 * call with nothing recording why it was granted.
 *
 * Opens on the pending queue because that is the job: everything else on this
 * screen is looking something up, and this is the only part that decides.
 */
export default function AgenciesReviewPage() {
  const [filter, setFilter] = useState<QueueFilter>('pending');
  const [reviewing, setReviewing] = useState<AgencyReviewItem | null>(null);
  const { data, error, isLoading, refresh } = useAgenciesForReview(filter);

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.agencies.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col space-y-3 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-4">
            <div>
              <div className="font-bold">بررسی و فعال‌سازی آژانس‌ها</div>
              <div className="text-[12px] text-slate-400">
                تا وقتی آژانسی فعال نشود، تورهایش در صفحهٔ عمومی دیده نمی‌شود.
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={refresh}>
              <IconRefresh className="size-4 ml-1" />
              بروزرسانی
            </Button>
          </div>

          {/* Two queues, one selection. The divider is load-bearing: the chips
              on the right ask about an *address*, and most of the rows they
              return belong to agencies the chips on the left call done. */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2">
            {QUEUE_FILTERS.map((item, index) => (
              <Fragment key={item.id}>
                {item.group === 'website' &&
                  QUEUE_FILTERS[index - 1]?.group === 'agency' && (
                    <span
                      aria-hidden
                      className="mx-1 h-5 w-px shrink-0 bg-slate-200"
                    />
                  )}
                <button
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    'rounded-xl px-3 py-1.5 text-[13px] font-medium transition-colors',
                    filter === item.id
                      ? 'bg-primary text-primary-ink'
                      : 'text-slate-500 hover:bg-slate-50',
                  )}
                >
                  {item.label}
                </button>
              </Fragment>
            ))}
          </div>

          <div className="grow overflow-auto">
            <div className="rounded-2xl bg-white p-4">
              <DataView
                data={data}
                error={error}
                isLoading={isLoading}
                isEmpty={(loaded) => !loaded?.items.length}
                emptyMessage={
                  filter === 'pending'
                    ? 'آژانسی در انتظار بررسی نیست.'
                    : filter === 'website-pending'
                      ? 'وب‌سایت بررسی‌نشده‌ای نمانده است.'
                      : 'آژانسی در این وضعیت وجود ندارد.'
                }
                onRetry={refresh}
              >
                {data?.items && (
                  <AgencyReviewList
                    agencies={data.items}
                    onReview={setReviewing}
                  />
                )}
              </DataView>
            </div>
          </div>
        </div>

        <AgencyReviewModal
          agency={reviewing}
          onClose={() => setReviewing(null)}
          onChanged={refresh}
          onUpdated={setReviewing}
        />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
