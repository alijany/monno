'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import {
  IconBrandInstagram,
  IconCertificate,
  IconClock,
  IconWorldWww,
} from '@tabler/icons-react';
import { ReactNode } from 'react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import {
  AgencyReviewItem,
  reviewStatusMeta,
  websiteReviewMeta,
} from './agencies.types';

/**
 * The queue. Each row answers "is this one ready to decide on?" without opening
 * it: the three chips are exactly the inputs to the decision, and a chip that is
 * off is a reason to look rather than a reason to reject.
 */
export function AgencyReviewList({
  agencies,
  onReview,
}: {
  agencies: AgencyReviewItem[];
  onReview: (agency: AgencyReviewItem) => void;
}) {
  const t = useTranslations('dashboard.agencies');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  return (
    <div className="flex flex-col gap-3">
      {agencies.map((agency) => (
        <div
          key={agency.id}
          className="grid grid-cols-1 items-center gap-3 rounded-2xl border border-slate-100 px-4 py-3 lg:grid-cols-[1fr_auto]"
        >
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-800">
                {agency.name}
              </span>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                  reviewStatusMeta[agency.status].tone,
                )}
              >
                {t(`statuses.${agency.status}`)}
              </span>
              {/* An E1-created row has no one behind it — reviewing it means something else. */}
              {!agency.hasOwner && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                  {t('list.noOwner')}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <IconClock className="size-3.5" />
                {t('list.registered', {
                  time: format.relativeTime(new Date(agency.createdAt), now),
                })}
              </span>
              {agency.phone && (
                <span dir="ltr" className="font-medium text-slate-600">
                  {agency.phone}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ReadinessChip
                icon={<IconWorldWww className="size-3.5" />}
                on={!!agency.website?.crawlConsent}
                label={
                  !agency.website
                    ? t('list.noWebsite')
                    : agency.website.crawlConsent
                      ? t('list.websiteWithConsent')
                      : t('list.websiteWithoutConsent')
                }
              />
              {/* Carried on the row, not just inside the modal: once a site is
                  decided on it leaves the website queue, and this chip is how
                  an operator finds it again from any other filter. */}
              {agency.website && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1',
                    websiteReviewMeta[agency.website.reviewStatus].tone,
                  )}
                >
                  {t(`websiteStatuses.${agency.website.reviewStatus}`)}
                </span>
              )}
              <ReadinessChip
                icon={<IconBrandInstagram className="size-3.5" />}
                on={agency.instagram?.status === 'connected'}
                label={
                  agency.instagram
                    ? `@${agency.instagram.username}`
                    : t('list.instagramDisconnected')
                }
                dir={agency.instagram ? 'ltr' : undefined}
              />
              <ReadinessChip
                icon={<IconCertificate className="size-3.5" />}
                on={!!agency.licenseNumber}
                label={
                  agency.licenseNumber
                    ? t('list.licenseRecorded')
                    : t('list.noLicense')
                }
              />
            </div>
          </div>

          <ReviewButton agency={agency} onReview={onReview} />
        </div>
      ))}
    </div>
  );
}

/**
 * Reads "بررسی" whenever *something* here is undecided — an unreviewed website
 * counts, because in the website queue every row belongs to an agency whose own
 * status was settled long ago, and "مشاهده" would tell the operator there is
 * nothing to do on the one screen where there is.
 */
function ReviewButton({
  agency,
  onReview,
}: {
  agency: AgencyReviewItem;
  onReview: (agency: AgencyReviewItem) => void;
}) {
  const t = useTranslations('dashboard.agencies');
  const decidable =
    agency.status === 'pending' || agency.website?.reviewStatus === 'pending';

  return (
    <Button
      size="sm"
      variant={decidable ? 'primary' : 'outline'}
      onClick={() => onReview(agency)}
      className={cn(
        'justify-self-start lg:justify-self-end',
        !decidable && 'border-slate-200 text-slate-600 hover:bg-slate-50',
      )}
    >
      {decidable ? t('list.review') : t('list.view')}
    </Button>
  );
}

function ReadinessChip({
  icon,
  label,
  on,
  dir,
}: {
  icon: ReactNode;
  label: string;
  on: boolean;
  dir?: 'ltr';
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1',
        on
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
          : 'bg-slate-50 text-slate-500 ring-slate-200',
      )}
    >
      {icon}
      <span dir={dir}>{label}</span>
    </span>
  );
}
