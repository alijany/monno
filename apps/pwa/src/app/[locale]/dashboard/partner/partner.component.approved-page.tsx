'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { useRouter } from '@/i18n/i18n.navigation';
import { DataView } from '@/ui/molecules';
import { ReactNode, useEffect } from 'react';
import { useMyPartner } from './partner.api';
import { MyPartner } from './partner.types';

/**
 * The frame of every page only an approved partner can use (brief 053): tours
 * to promote, the storefront, sales, and the approved application. Their API
 * answers 403 to everyone else, so anyone else is sent to the program page,
 * which explains where their application stands, before the page's own
 * requests are made.
 */
export function ApprovedPartnerPage({
  children,
}: {
  children: (partner: MyPartner) => ReactNode;
}) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute allowedRoles={RouteItems.partner.roles}>
        <DashboardLayout>
          <ApprovedOnly>{children}</ApprovedOnly>
        </DashboardLayout>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}

function ApprovedOnly({
  children,
}: {
  children: (partner: MyPartner) => ReactNode;
}) {
  const router = useRouter();
  const { data, error, isLoading, refresh } = useMyPartner();
  const partner = data?.partner;
  const approved = partner?.status === 'approved';
  // A known answer only: a failed read is reported here, not redirected.
  const refused = !!data && !approved;

  useEffect(() => {
    if (refused) router.replace('/dashboard/partner');
  }, [refused, router]);

  // The scroll column sits outside `DataView`, whose wrapper would otherwise
  // break the dashboard's flex height chain and stop the page scrolling.
  return (
    <div className="flex grow flex-col gap-4 overflow-auto">
      <DataView data={data} error={error} isLoading={isLoading} onRetry={refresh}>
        {partner && approved ? (
          <div className="flex flex-col gap-4">{children(partner)}</div>
        ) : null}
      </DataView>
    </div>
  );
}
