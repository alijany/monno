'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { useProductCapabilities } from '@/components/product-capabilities/product-capabilities.api';
import { Link } from '@/i18n/i18n.navigation';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconSparkles } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useMyAgency } from '../../agency/agency.api';
import { can } from '../../agency/agency.types';
import { useFeatureInterests } from '../features.api';
import { FeatureRequestCard } from '../features.component.request-card';

const RETURN_PATH = '/dashboard/features/instagram';

/**
 * Where an agency says which future Instagram capability it needs
 * (docs/engine/e4-agency-shell.md §Agency feature-demand evidence).
 *
 * Optional and never part of setup: tours and manual lead work do not depend
 * on it, and a request here is expressed interest — not a connection, a
 * permission or a promised date.
 */
export default function FutureInstagramFeaturesPage() {
  const t = useTranslations('dashboard.futureFeatures');
  const agency = useMyAgency();
  const hasAgency = !!agency.data?.agency;
  const interests = useFeatureInterests(hasAgency);
  const { instagramAvailable } = useProductCapabilities();
  const canWrite = can(agency.data?.membership, 'feature-interest:write');

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
              {t('title')}
            </h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t('intro')}
            </p>
            {!instagramAvailable && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-6 text-amber-800 ring-1 ring-amber-100">
                {t('unavailable')}
              </p>
            )}
          </header>

          <DataView
            data={agency.data}
            error={agency.error}
            isLoading={agency.isLoading}
            onRetry={agency.refresh}
            errorMessage={t('loadError')}
            retryText={t('retry')}
          >
            {!hasAgency ? (
              <section className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
                <IconSparkles
                  className="mx-auto size-10 text-slate-300"
                  aria-hidden
                />
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {t('noAgency')}
                </p>
                <Link
                  href={`/for-agencies/register?redirect=${encodeURIComponent(RETURN_PATH)}`}
                  className="mt-4 inline-block"
                >
                  <Button size="sm">{t('noAgencyAction')}</Button>
                </Link>
              </section>
            ) : (
              <section className="rounded-2xl border border-line bg-white">
                <DataView
                  data={interests.data}
                  error={interests.error}
                  isLoading={interests.isLoading}
                  onRetry={interests.refresh}
                  errorMessage={t('loadError')}
                  retryText={t('retry')}
                  variant="inline"
                >
                  <div className="divide-y divide-line">
                    {interests.data?.items.map(({ feature, request }) => (
                      <FeatureRequestCard
                        // Remount after a save so the draft starts from the record.
                        key={`${feature}-${request?.changedAt ?? 'none'}`}
                        feature={feature}
                        request={request}
                        canWrite={canWrite}
                        onSaved={interests.refresh}
                      />
                    ))}
                  </div>
                  {!canWrite && (
                    <p className="border-t border-line p-4 text-sm text-slate-500 lg:p-5">
                      {t('readOnly')}
                    </p>
                  )}
                </DataView>
              </section>
            )}
          </DataView>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
