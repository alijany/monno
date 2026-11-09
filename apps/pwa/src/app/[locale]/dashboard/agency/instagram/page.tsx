'use client';

import { InstagramAvailability } from '@/components/product-capabilities/product-capabilities.component.instagram';

import { DataView } from '@/ui/molecules';
import { IconShieldLock } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/i18n.navigation';
import { Suspense, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { useMyAgency } from '../agency.api';
import { can } from '../agency.types';
import { useInstagramConnection } from './instagram.api';
import { InstagramConnectionCard } from './instagram.component.connection-card';
import { ConnectResult } from './instagram.types';

export default function InstagramPage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <InstagramAvailability shell={false}><InstagramContent /></InstagramAvailability>
    </Suspense>
  );
}

function InstagramContent() {
  const t = useTranslations('dashboard.instagram');
  const connection = useInstagramConnection();
  const agency = useMyAgency();

  useConnectResultToast(connection.refresh);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
          {t('title')}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t('intro')}</p>
      </header>

      <DataView
        data={connection.data}
        error={connection.error}
        isLoading={connection.isLoading || agency.isLoading}
        onRetry={connection.refresh}
        errorMessage={t('loadError')}
      >
        <InstagramConnectionCard
          account={connection.data?.account ?? null}
          hasAgency={!!agency.data?.agency}
          canManage={can(agency.data?.membership, 'instagram:connect')}
          onChanged={connection.refresh}
        />
      </DataView>

      <PermissionsNote />
    </div>
  );
}

/**
 * The OAuth callback lands back here with `?result=`. Toast it once, then strip
 * the parameter so a refresh (or a shared URL) doesn't replay a stale outcome.
 */
function useConnectResultToast(onConnected: () => void) {
  const t = useTranslations('dashboard.instagram.results');
  const searchParams = useSearchParams();
  const router = useRouter();
  const handled = useRef(false);

  useEffect(() => {
    const result = searchParams.get('result') as ConnectResult | null;
    if (!result || handled.current) return;

    handled.current = true;

    if (result === 'connected') {
      toast.success(t('connected'));
      onConnected();
    } else {
      // An unknown code is still a failure worth naming — fall back rather than
      // rendering a raw key or nothing at all.
      const known: ConnectResult[] = [
        'unavailable',
        'denied',
        'invalid_state',
        'account_taken',
        'exchange_failed',
      ];
      toast.error(t(known.includes(result) ? result : 'unknown'));
    }

    router.replace('/dashboard/agency/instagram');
  }, [searchParams, router, onConnected, t]);
}

function PermissionsNote() {
  const t = useTranslations('dashboard.instagram.safety');

  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6">
      <h2 className="flex items-center gap-2 font-bold text-slate-900">
        <IconShieldLock className="size-5 text-slate-400" />
        {t('title')}
      </h2>
      <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
        <li>{t('password')}</li>
        <li>{t('approval')}</li>
        <li>{t('revoke')}</li>
      </ul>
    </section>
  );
}
