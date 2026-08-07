'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconPlus, IconRefresh } from '@tabler/icons-react';
import { useState } from 'react';
import { useTours } from './tours.api';
import { CreateTourModal } from './tours.component.create-modal';
import { TourList } from './tours.component.list';

export default function ToursPage() {
  const [capacityStatus, setCapacityStatus] = useState('');
  const { data, error, isLoading, refresh } = useTours({
    capacityStatus: capacityStatus || undefined,
  });
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.tours.roles}>
      <DashboardLayout>
        <div className="space-y-3 grow flex flex-col overflow-hidden">
          <div className="p-4 rounded-2xl bg-white flex items-center gap-4 justify-between">
            <div>
              <div className="font-bold">تورها</div>
              <div className="text-[12px] text-slate-400">
                داده‌ی ساختاریافته‌ی موتور تور — همه‌ی کانال‌ها
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600"
                value={capacityStatus}
                onChange={(e) => setCapacityStatus(e.target.value)}
              >
                <option value="">همه‌ی ظرفیت‌ها</option>
                <option value="available">موجود</option>
                <option value="filled">تکمیل</option>
                <option value="unknown">نامشخص</option>
              </select>
              <Button variant="outline" size="sm" onClick={refresh}>
                <IconRefresh className="size-4 ml-1" />
                بروزرسانی
              </Button>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <IconPlus className="size-4 ml-1" />
                تور جدید
              </Button>
            </div>
          </div>

          <div className="grow overflow-auto">
            <div className="p-4 rounded-2xl bg-white">
              <DataView
                data={data}
                error={error}
                isLoading={isLoading}
                isEmpty={(d) => !d?.items.length}
                emptyMessage="هنوز توری ثبت نشده است."
                onRetry={refresh}
              >
                {data?.items && (
                  <TourList tours={data.items} onChanged={refresh} />
                )}
              </DataView>
            </div>
          </div>
        </div>

        <CreateTourModal
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={refresh}
        />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
