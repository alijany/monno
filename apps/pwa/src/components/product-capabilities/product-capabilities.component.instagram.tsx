'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/i18n.navigation';
import { DataView } from '@/ui/molecules';
import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { useProductCapabilities } from './product-capabilities.api';

/** Children mount only after the server confirms availability. */
export function InstagramAvailability({ children, shell = true }: {
  children: React.ReactNode;
  shell?: boolean;
}) {
  const query = useProductCapabilities();
  const t = useTranslations('dashboard.availability');
  const content = (
    <DataView data={query.data} error={query.error} isLoading={query.isLoading}
      onRetry={query.refresh} errorMessage={t('loadError')}>
      {query.instagramAvailable ? children : (
        <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
          <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">{t('body')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/dashboard/features/instagram" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary-700 hover:bg-canvas focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              {t('request')}
            </Link>
            <Link href="/dashboard" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-canvas focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              {t('return')}
            </Link>
          </div>
        </section>
      )}
    </DataView>
  );
  return shell && !query.instagramAvailable
    ? <ProtectedRoute><DashboardLayout>{content}</DashboardLayout></ProtectedRoute>
    : content;
}
