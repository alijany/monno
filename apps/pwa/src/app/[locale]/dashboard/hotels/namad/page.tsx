'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { NamadImportPanel } from '../hotels.component.namad-import';

export default function NamadImportPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.hotels.roles}>
      <DashboardLayout>
        <NamadImportPanel />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
