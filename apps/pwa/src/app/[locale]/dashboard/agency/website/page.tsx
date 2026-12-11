'use client';

import { PriceBasisField } from '@/components/pricing-settings/pricing-settings.component.fields';
import { Link } from '@/i18n/i18n.navigation';
import { DataView } from '@/ui/molecules';
import { IconShieldLock } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useMyAgency } from '../agency.api';
import { can, MyAgency } from '../agency.types';
import { useSetPricingSettings } from './website.api';
import { WebsiteCard } from './website.component.card';

/**
 * The agency's website channel (E4-8) — the seam between the panel and the tour
 * engine. Its own surface rather than a field on the agency form, because
 * consent must be its own act: bundled into the identity form, every later
 * "fix my phone number" save would re-affirm or withdraw permission to crawl.
 *
 * It is also the *only* place consent is asked (E4-11). Signup takes the address
 * and says so; the explanation below is what makes the grant an informed one.
 */
export default function WebsitePage() {
  const t = useTranslations('dashboard.website');
  const { data, error, isLoading, refresh } = useMyAgency();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
          {t('title')}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t('intro')}</p>
      </header>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
        errorMessage={t('loadError')}
      >
        <WebsiteCard
          website={data?.agency?.website}
          hasAgency={!!data?.agency}
          onChanged={refresh}
        />
        {data?.agency && (
          <PricingSettingsSection
            agency={data.agency}
            canManage={can(data.membership, 'channel:manage')}
          />
        )}
      </DataView>

      <HowItWorksNote />
    </div>
  );
}

/**
 * What a crawled price means when its page does not say. Instant checkout
 * used to sit here too; it moved to the bookings page, so the one line
 * pointing there catches anyone who looks for it in the old place.
 */
function PricingSettingsSection({
  agency,
  canManage,
}: {
  agency: MyAgency;
  canManage: boolean;
}) {
  const t = useTranslations('dashboard.pricingSettings');
  const { submit, isLoading } = useSetPricingSettings();

  return (
    <section className="mt-6 space-y-3 rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
      <h2 className="font-bold text-slate-900">{t('title')}</h2>
      {!canManage && (
        <p className="text-xs leading-5 text-slate-500">{t('ownerOnly')}</p>
      )}
      <PriceBasisField
        value={agency.defaultPriceBasis}
        onSave={submit}
        isSaving={isLoading}
        readOnly={!canManage}
      />
      <p className="text-xs leading-5 text-slate-500">
        {t('instantMoved')}{' '}
        <Link
          href="/dashboard/bookings"
          className="font-medium text-primary-700 underline decoration-primary-200 underline-offset-4 hover:decoration-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t('instantMovedLink')}
        </Link>
      </p>
    </section>
  );
}

/**
 * Sets expectations before they're violated: consent doesn't publish tours, a
 * human has to wire the site up first, and that may take a while.
 */
function HowItWorksNote() {
  const t = useTranslations('dashboard.website.howItWorks');

  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6">
      <h2 className="flex items-center gap-2 font-bold text-slate-900">
        <IconShieldLock className="size-5 text-slate-400" />
        {t('title')}
      </h2>
      <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
        <li>{t('publicOnly')}</li>
        <li>{t('notImmediate')}</li>
        <li>{t('stoppable')}</li>
        <li>{t('activationRequired')}</li>
      </ul>
    </section>
  );
}
