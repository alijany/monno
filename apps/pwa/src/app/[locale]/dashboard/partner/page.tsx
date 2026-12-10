'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useMyPartner } from './partner.api';
import { PartnerApplicationForm } from './partner.component.form';
import { PartnerOffersTab } from './partner.component.offers';
import { PartnerOrdersTab } from './partner.component.orders';
import { PartnerSelectionTab } from './partner.component.selection';
import { PartnerStatusPanel } from './partner.component.status';
import { StorefrontAddressPanel } from './partner.component.storefront';
import { MyPartner } from './partner.types';

/**
 * The sales-partner program from the applicant's side (E10-1): the
 * application until there is one, then its status. Partnership is not a role,
 * so what this page shows is decided by the application alone. An approved
 * partner also gets the offer catalog and their selection (E10-3) and the
 * bookings attributed to them with their commission (E10-9).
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
        {partner?.status === 'approved' ? (
          <ApprovedPartnerTabs partner={partner} />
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

type PartnerTab = 'offers' | 'selection' | 'orders' | 'application';
const PARTNER_TABS: PartnerTab[] = [
  'offers',
  'selection',
  'orders',
  'application',
];

/**
 * Only an approved partner reaches the catalog: the API refuses everyone else,
 * and showing them the tabs would promise something it then refuses.
 */
function ApprovedPartnerTabs({ partner }: { partner: MyPartner }) {
  const t = useTranslations('partner.tabs');
  const [active, setActive] = useState<PartnerTab>('offers');

  return (
    <div className="flex flex-col gap-4">
      <StorefrontAddressPanel slug={partner.slug} />

      <div
        role="tablist"
        aria-label={t('label')}
        className="-mb-px flex gap-1 overflow-x-auto border-b border-line"
      >
        {PARTNER_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`partner-tab-${tab}`}
            aria-selected={active === tab}
            aria-controls={`partner-panel-${tab}`}
            onClick={() => setActive(tab)}
            className={cn(
              'flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              active === tab
                ? 'border-primary text-primary-700'
                : 'border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-700',
            )}
          >
            {t(tab)}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`partner-panel-${active}`}
        aria-labelledby={`partner-tab-${active}`}
      >
        {active === 'offers' && <PartnerOffersTab />}
        {active === 'selection' && (
          <PartnerSelectionTab
            slug={partner.slug}
            onBrowseOffers={() => setActive('offers')}
          />
        )}
        {active === 'orders' && <PartnerOrdersTab />}
        {active === 'application' && (
          // Approved applications are not editable, so there is no edit path.
          <PartnerStatusPanel partner={partner} onEdit={() => undefined} />
        )}
      </div>
    </div>
  );
}
