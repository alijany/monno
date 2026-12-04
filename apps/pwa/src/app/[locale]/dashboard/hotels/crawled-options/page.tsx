'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Suspense } from 'react';
import { CrawledOptionsPanel } from '../hotels.component.crawled-options';

export default function CrawledOptionsPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.hotels.roles}>
      <DashboardLayout>
        <Suspense fallback={null}>
          <CrawledOptionsPanel />
        </Suspense>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
