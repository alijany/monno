'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { useMyPartner } from '../partner.api';
import { StorefrontDesign } from '../partner.component.storefront-design';

/**
 * Storefront design (E10-6). Approved partners only: the API refuses everyone
 * else, so anyone else is pointed back to the program page instead of shown
 * controls that would be refused.
 */
export default function PartnerStorefrontPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.partner.roles}>
      <DashboardLayout>
        <PartnerStorefront />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

function PartnerStorefront() {
  const t = useTranslations('partner.design');
  const { data, error, isLoading, refresh } = useMyPartner();
  const partner = data?.partner;

  // The scroll column sits outside `DataView`, whose wrapper would otherwise
  // break the dashboard's flex height chain and stop the page scrolling.
  return (
    <div className="flex grow flex-col gap-4 overflow-auto">
      <DataView data={data} error={error} isLoading={isLoading} onRetry={refresh}>
        {partner?.status === 'approved' ? (
          <StorefrontDesign partner={partner} />
        ) : (
          <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
              {t('title')}
            </h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t('notApproved')}
            </p>
            <Link
              href="/dashboard/partner"
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-[13px] font-semibold text-primary-ink hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('back')}
            </Link>
          </section>
        )}
      </DataView>
    </div>
  );
}
