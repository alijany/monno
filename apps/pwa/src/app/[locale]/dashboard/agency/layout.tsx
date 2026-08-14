'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { AgencyTabs } from './agency.component.tabs';

/**
 * The shell shared by the agency's three setup surfaces (E4-11) — identity,
 * Instagram, website. Holding `ProtectedRoute`, `DashboardLayout` and the tab
 * strip here means each page below renders only its own content, and the tabs
 * cannot drift apart between them.
 */
export default function AgencySegmentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-6 overflow-hidden">
          <AgencyTabs />
          <div className="grow overflow-auto pb-2">{children}</div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
