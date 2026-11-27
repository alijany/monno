'use client';

import { SupportModal } from '@/components/support/support.component.modal';
import { brand } from '@/config/brand.config';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import {
  IconExternalLink,
  IconLifebuoy,
  IconMessage2,
  IconPencil,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { ReactNode, useState } from 'react';
import {
  MyPartner,
  partnerStatusMeta,
  storefrontAddress,
} from './partner.types';

/**
 * What the applicant sees once they have applied: where the application
 * stands and what, if anything, they can do next — then what they sent.
 */
export function PartnerStatusPanel({
  partner,
  onEdit,
}: {
  partner: MyPartner;
  onEdit: () => void;
}) {
  const t = useTranslations('partner');
  const format = useFormatter();
  const [supportOpen, setSupportOpen] = useState(false);
  const { status } = partner;
  const editable = status === 'pending' || status === 'rejected';

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
              partnerStatusMeta[status].tone,
            )}
          >
            {t(`statuses.${status}`)}
          </span>
          <span className="text-[12px] text-slate-500">
            {t('state.appliedAt', {
              date: format.dateTime(new Date(partner.appliedAt), 'full'),
            })}
          </span>
        </div>

        <h2 className="mt-3 text-[15px] font-bold text-slate-900">
          {t(`state.${status}.title`)}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          {t(`state.${status}.body`)}
        </p>

        {partner.reviewNote && (
          <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <IconMessage2 className="size-4" aria-hidden />
              {t('state.noteLabel')}
            </p>
            <p dir="auto" className="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">
              {partner.reviewNote}
            </p>
          </div>
        )}

        {(status === 'approved' || status === 'suspended') && (
          <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-xs font-semibold text-slate-500">
              {t('summary.address')}
            </p>
            {/* Its own line, so a hyphen in the name is never where it wraps. */}
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              <bdi dir="ltr" className="break-all">
                {storefrontAddress(partner.slug)}
              </bdi>
            </p>
          </div>
        )}

        {status === 'suspended' && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSupportOpen(true)}
              className="gap-1.5"
            >
              <IconLifebuoy className="size-4" aria-hidden />
              {t('state.suspended.contactSupport')}
            </Button>
            <span className="text-[13px] text-slate-500">
              {t.rich('state.suspended.emailLine', {
                email: () => (
                  <a
                    href={`mailto:${brand.contact.email}`}
                    dir="ltr"
                    className="font-medium text-primary-700 hover:underline"
                  >
                    {brand.contact.email}
                  </a>
                ),
              })}
            </span>
          </div>
        )}

        {editable && (
          <Button onClick={onEdit} className="mt-4 gap-1.5">
            <IconPencil className="size-4" aria-hidden />
            {t('state.edit')}
          </Button>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <h2 className="text-[15px] font-bold text-slate-900">
          {t('summary.title')}
        </h2>
        <dl className="mt-3 divide-y divide-line">
          <SummaryRow label={t('summary.displayName')}>
            <bdi dir="auto">{partner.displayName}</bdi>
          </SummaryRow>
          <SummaryRow label={t('summary.address')}>
            <bdi dir="ltr" className="break-all">
              {storefrontAddress(partner.slug)}
            </bdi>
          </SummaryRow>
          {partner.bio && (
            <SummaryRow label={t('summary.bio')}>
              <p dir="auto" className="whitespace-pre-line">{partner.bio}</p>
            </SummaryRow>
          )}
          <SummaryRow label={t('summary.channels')}>
            <ul className="flex flex-col gap-1.5">
              {partner.channels.map((channel, index) => (
                <li key={`${channel.url}-${index}`} className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                    {t(`channelTypes.${channel.type}`)}
                  </span>
                  <a
                    href={channel.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    dir="ltr"
                    className="inline-flex min-w-0 items-center gap-1 text-primary-700 hover:underline"
                  >
                    <span className="truncate">{channel.url.replace(/^https?:\/\//, '')}</span>
                    <IconExternalLink className="size-3.5 shrink-0" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </SummaryRow>
          <SummaryRow label={t('summary.audience')}>
            <p dir="auto" className="whitespace-pre-line">{partner.audienceDescription}</p>
          </SummaryRow>
        </dl>
      </section>

      <SupportModal isOpen={supportOpen} onClose={() => setSupportOpen(false)} />
    </div>
  );
}

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-[13px] font-medium text-slate-500">{label}</dt>
      <dd className="min-w-0 text-sm leading-6 text-slate-800">{children}</dd>
    </div>
  );
}
