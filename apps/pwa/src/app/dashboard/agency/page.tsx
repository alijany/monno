'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { DataView } from '@/ui/molecules';
import { useMyAgency } from './agency.api';
import { AgencyForm } from './agency.component.form';

export default function AgencyPage() {
  const { data, error, isLoading, refresh } = useMyAgency();

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow overflow-auto">
          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            onRetry={refresh}
            errorMessage="اطلاعات آژانس بارگذاری نشد."
          >
            <AgencyForm agency={data?.agency ?? null} onSaved={refresh} />
          </DataView>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
