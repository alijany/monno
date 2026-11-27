'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { partnerStatusMeta, storefrontAddress } from '../partner/partner.types';
import { PartnerReviewItem } from './partners.types';

/** The queue: each row says who applied, under what name, and whether it is waiting. */
export function PartnerReviewList({
  partners,
  onReview,
}: {
  partners: PartnerReviewItem[];
  onReview: (partner: PartnerReviewItem) => void;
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
          <li
            key={partner.id}
            className="grid grid-cols-1 items-center gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:p-5"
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

            <Button
              size="sm"
              variant={decidable ? 'primary' : 'outline'}
              onClick={() => onReview(partner)}
              className="justify-self-start lg:justify-self-end"
            >
              {decidable ? t('admin.list.review') : t('admin.list.view')}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
