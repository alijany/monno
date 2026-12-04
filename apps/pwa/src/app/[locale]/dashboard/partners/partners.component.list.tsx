'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { partnerStatusMeta, storefrontAddress } from '../partner/partner.types';
import { PartnerReviewItem } from './partners.types';

/**
 * The directory: each row says who applied, under what name, and whether it is
 * waiting, and opens the partner's detail page.
 */
export function PartnerList({
  partners,
  linkParams,
}: {
  partners: PartnerReviewItem[];
  /** The list's own filter, search and page, carried to the detail page and back. */
  linkParams: string;
}) {
  const t = useTranslations('partner');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {partners.map((partner) => {
        const decidable = partner.status === 'pending';
        const contact = partner.owner.phone ?? partner.owner.email;
        return (
          <li key={partner.id}>
            <Link
              href={`/dashboard/partners/${partner.id}${linkParams ? `?${linkParams}` : ''}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 outline-none transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary lg:p-5"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span dir="auto" className="font-semibold text-slate-900">
                    {partner.displayName}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                      partnerStatusMeta[partner.status].tone,
                    )}
                  >
                    {t(`statuses.${partner.status}`)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-slate-500">
                  <bdi dir="ltr" className="break-all font-medium text-slate-600">
                    {storefrontAddress(partner.slug)}
                  </bdi>
                  <span aria-hidden>·</span>
                  <span>
                    {t('admin.list.applied', {
                      time: format.relativeTime(new Date(partner.appliedAt), now),
                    })}
                  </span>
                  <span aria-hidden>·</span>
                  <span>
                    {t('admin.list.channelCount', {
                      count: partner.channels.length,
                    })}
                  </span>
                  {contact && (
                    <>
                      <span aria-hidden>·</span>
                      <bdi dir="ltr">{contact}</bdi>
                    </>
                  )}
                </div>
              </div>

              <span
                className={cn(
                  'inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-[13px] font-medium',
                  decidable ? 'bg-primary text-primary-ink' : 'text-slate-600',
                )}
              >
                {decidable ? t('admin.list.review') : t('admin.list.view')}
                <IconChevronLeft aria-hidden className="size-4 ltr:hidden" />
                <IconChevronRight aria-hidden className="size-4 rtl:hidden" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
