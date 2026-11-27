'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useMyPartner } from './partner.api';
import { PartnerApplicationForm } from './partner.component.form';
import { PartnerStatusPanel } from './partner.component.status';

/**
 * The sales-partner program from the applicant's side (E10-1): the
 * application until there is one, then its status. Partnership is not a role,
 * so what this page shows is decided by the application alone.
 */
export default function PartnerPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.partner.roles}>
      <DashboardLayout>
        <PartnerProgram />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

/** Inside the guard, so nothing is requested for a reader it turns away. */
function PartnerProgram() {
  const t = useTranslations('partner');
  const { data, error, isLoading, refresh, mutate } = useMyPartner();
  const [editing, setEditing] = useState(false);
  const partner = data?.partner ?? null;

  return (
    <div className="flex grow flex-col gap-4 overflow-auto">
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
          {t('applicant.title')}
        </h1>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          {t('applicant.intro')}
        </p>
      </header>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
      >
        {partner && !editing ? (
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
