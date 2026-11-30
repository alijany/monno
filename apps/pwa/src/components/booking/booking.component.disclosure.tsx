'use client';

import { brand } from '@/config/brand.config';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconBuildingStore,
  IconHeadset,
  IconMail,
  IconPhone,
  IconShieldCheck,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';

/**
 * The three things a traveler must see before paying and again on every
 * order (docs/discovery/partner-tour-sales.md §Booking and payment
 * requirements, items 2–3): which agency runs the tour, what Veravoy does in
 * the booking, and a support route that actually connects.
 */
export function BookingDisclosure({
  agencyName,
  reference,
  className,
}: {
  agencyName: string;
  /** Shown with the support route once an order exists. */
  reference?: string;
  className?: string;
}) {
  const t = useTranslations('booking.disclosure');

  return (
    <section
      aria-labelledby="booking-disclosure-title"
      className={cn('rounded-2xl border border-line bg-white p-4 lg:p-5', className)}
    >
      <h2 id="booking-disclosure-title" className="text-[15px] font-bold text-slate-900">
        {t('title')}
      </h2>
      <ul className="mt-3 flex flex-col gap-3 text-[13px] leading-6 text-slate-700">
        <li className="flex items-start gap-2.5">
          <IconBuildingStore className="mt-0.5 size-5 shrink-0 text-primary-700" aria-hidden />
          <span>
            {t.rich('agency', {
              agency: agencyName,
              b: (chunks) => <bdi className="font-semibold text-slate-900">{chunks}</bdi>,
            })}
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <IconShieldCheck className="mt-0.5 size-5 shrink-0 text-primary-700" aria-hidden />
          <span>{t('role')}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <IconHeadset className="mt-0.5 size-5 shrink-0 text-primary-700" aria-hidden />
          <div className="min-w-0">
            <p>
              {reference
                ? t.rich('supportWithReference', {
                    reference,
                    // Monospace and LTR: Persian fonts draw 7 like V, and the
                    // reference alphabet holds both.
                    code: (chunks) => (
                      <span dir="ltr" className="font-mono font-semibold text-slate-900">
                        {chunks}
                      </span>
                    ),
                  })
                : t('support')}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <a
                href={`tel:${brand.contact.supportPhone}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-semibold text-primary-700 transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <IconPhone className="size-4" aria-hidden />
                <span dir="ltr">{brand.contact.supportPhoneDisplay}</span>
              </a>
              <a
                href={`mailto:${brand.contact.email}${reference ? `?subject=${encodeURIComponent(reference)}` : ''}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-semibold text-primary-700 transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <IconMail className="size-4" aria-hidden />
                <span dir="ltr">{brand.contact.email}</span>
              </a>
            </div>
          </div>
        </li>
      </ul>
    </section>
  );
}

const POLICY_ROWS = ['month', 'days21', 'hours72', 'late'] as const;

/**
 * The standard package cancellation table (`standard_package_v1`), whose text
 * is `partnerOffer.policy.standard_package_v1`. The order snapshots the policy
 * id, so this renders the policy the traveler accepted.
 */
export function CancellationPolicy({ className }: { className?: string }) {
  const t = useTranslations('partnerOffer.policy.standard_package_v1');

  return (
    <section className={cn('flex flex-col gap-2', className)}>
      <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
      <p className="text-[13px] leading-relaxed text-slate-600">{t('intro')}</p>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-start text-[12px]">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-2 text-start font-medium">{t('columns.when')}</th>
              <th scope="col" className="px-3 py-2 text-end font-medium">{t('columns.penalty')}</th>
              <th scope="col" className="px-3 py-2 text-end font-medium">{t('columns.refund')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-slate-700">
            {POLICY_ROWS.map((row) => (
              <tr key={row}>
                <td className="px-3 py-2">{t(`rows.${row}.when`)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-end">{t(`rows.${row}.penalty`)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-end">{t(`rows.${row}.refund`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
