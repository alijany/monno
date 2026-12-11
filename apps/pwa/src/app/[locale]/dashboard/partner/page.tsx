'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { useRouter } from '@/i18n/i18n.navigation';
import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useMyPartner } from './partner.api';
import { PartnerApplicationForm } from './partner.component.form';
import { PartnerHome } from './partner.component.home';
import { PartnerStatusPanel } from './partner.component.status';
import { MyPartner } from './partner.types';

/**
 * The partner's front door. Until approval it is the sales-partner program
 * from the applicant's side (E10-1): the application until there is one, then
 * its status. Partnership is not a role, so what this page shows is decided by
 * the application alone. An approved partner gets their home instead (brief
 * 053); tours, the storefront and sales are pages of their own.
 */
export default function PartnerPage() {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute allowedRoles={RouteItems.partner.roles}>
        <DashboardLayout>
          <PartnerProgram />
        </DashboardLayout>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}

/** Inside the guard, so nothing is requested for a reader it turns away. */
function PartnerProgram() {
  const t = useTranslations('partner');
  const { data, error, isLoading, refresh, mutate } = useMyPartner();
  const [editing, setEditing] = useState(false);
  const partner = data?.partner ?? null;
  const approved = partner?.status === 'approved';

  return (
    <div className="flex grow flex-col gap-4 overflow-auto">
      {/* The program pitch is for people deciding whether to apply; an
          approved partner's page opens on their storefront instead. Held
          back while loading so it never flashes before that header. */}
      {!isLoading && !approved && (
        <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
          <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
            {t('applicant.title')}
          </h1>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('applicant.intro')}
          </p>
        </header>
      )}

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
        className="flex flex-col gap-4"
      >
        {partner && approved ? (
          // `useSearchParams` needs a Suspense boundary in the App Router.
          <Suspense fallback={null}>
            <ApprovedHome partner={partner} />
          </Suspense>
        ) : partner && !editing ? (
          <PartnerStatusPanel
            partner={partner}
            onEdit={() => setEditing(true)}
          />
        ) : (
          <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h2 className="text-[15px] font-bold text-slate-900">
              {partner ? t('form.editTitle') : t('form.createTitle')}
            </h2>
            {!partner && (
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {t('form.createIntro')}
              </p>
            )}
            <div className="mt-5">
              <PartnerApplicationForm
                // Re-mounted per application state so its defaults are the
                // ones it opens with, not the ones it last closed with.
                key={partner ? `${partner.id}-${partner.status}` : 'new'}
                partner={partner ?? undefined}
                onSaved={(saved) => {
                  mutate({ partner: saved }, { revalidate: false });
                  setEditing(false);
                }}
                onCancel={partner ? () => setEditing(false) : undefined}
              />
            </div>
          </section>
        )}
      </DataView>
    </div>
  );
}

/**
 * Where the tabs this page used to carry (`?tab=`) live now, so a link saved
 * before the split still lands on the same content.
 */
const TAB_ROUTES: Record<string, string> = {
  offers: '/dashboard/partner/tours',
  selection: '/dashboard/partner/storefront',
  orders: '/dashboard/partner/sales',
  application: '/dashboard/partner/application',
};

function ApprovedHome({ partner }: { partner: MyPartner }) {
  const router = useRouter();
  const tab = useSearchParams().get('tab');
  const target = tab && Object.hasOwn(TAB_ROUTES, tab) ? TAB_ROUTES[tab] : undefined;

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  return target ? null : <PartnerHome partner={partner} />;
}
