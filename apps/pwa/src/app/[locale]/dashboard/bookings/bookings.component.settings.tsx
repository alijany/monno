'use client';

import { InstantCheckoutField } from '@/components/pricing-settings/pricing-settings.component.fields';
import { cn } from '@/libs/style/style.util.helpers';
import { IconBolt, IconMessage2Dollar } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { MyAgency } from '../agency/agency.types';
import { useSetBookingSettings } from './bookings.api';

/**
 * How new bookings arrive, at the top of the page they arrive on: paid at once
 * and confirmed afterwards (instant checkout), or quoted first. Closed it is
 * one line saying which; opened it shows both choices and the conditions that
 * still send an instant booking to the agency first. Anyone may open it;
 * only the owner may change it.
 */
export function BookingSettingsCard({
  agency,
  canManage,
}: {
  agency: MyAgency;
  canManage: boolean;
}) {
  const t = useTranslations('dashboard.bookingSettings');
  const { submit, isLoading } = useSetBookingSettings();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const instant = agency.instantCheckout;
  const Icon = instant ? IconBolt : IconMessage2Dollar;

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl',
            instant ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600',
          )}
          aria-hidden
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 grow">
          <h2 className="text-sm font-semibold text-slate-900">{t('title')}</h2>
          <p className="mt-0.5 text-[13px] leading-6 text-slate-600">
            {t(instant ? 'current.instant' : 'current.quote')}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
          className="-my-1 -me-2 inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-xs font-medium text-primary-700 transition-colors duration-200 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {open ? t('done') : canManage ? t('change') : t('details')}
        </button>
      </div>

      {open && (
        <div id={panelId} className="mt-4 space-y-3 border-t border-line pt-4">
          {!canManage && (
            <p className="text-xs leading-5 text-slate-500">{t('ownerOnly')}</p>
          )}
          <InstantCheckoutField
            value={instant}
            onSave={submit}
            isSaving={isLoading}
            readOnly={!canManage}
          />
          <ul className="list-disc space-y-1 ps-5 text-xs leading-5 text-slate-500">
            <li>{t('conditions')}</li>
            <li>{t('perTour')}</li>
          </ul>
        </div>
      )}
    </section>
  );
}
