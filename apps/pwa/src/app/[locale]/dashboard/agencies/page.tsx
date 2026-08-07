'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconRefresh } from '@tabler/icons-react';
import { useState } from 'react';
import { useAgenciesForReview } from './agencies.api';
import { AgencyReviewList } from './agencies.component.list';
import { AgencyReviewModal } from './agencies.component.review-modal';
import {
  AgencyReviewItem,
  STATUS_FILTERS,
  StatusFilter,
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
  const [filter, setFilter] = useState<StatusFilter>('pending');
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

          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2">
            {STATUS_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={cn(
                  'rounded-xl px-3 py-1.5 text-[13px] font-medium transition-colors',
                  filter === item.id
                    ? 'bg-primary text-white'
                    : 'text-slate-500 hover:bg-slate-50',
                )}
              >
                {item.label}
              </button>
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
        />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
