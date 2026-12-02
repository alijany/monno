'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { ProfileForm } from '@/components/profile/profile.component.form';

export default function DashboardProfilePage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6 grow flex flex-col overflow-auto">
          <ProfileForm stickyHeader />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
