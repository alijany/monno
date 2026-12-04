'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconBrandInstagram,
  IconCertificate,
  IconChevronLeft,
  IconChevronRight,
  IconWorldWww,
} from '@tabler/icons-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { ReactNode } from 'react';
import {
  AgencyReviewItem,
  hasOpenDecision,
  reviewStatusMeta,
  websiteReviewMeta,
} from './agencies.types';

/**
 * The directory. Each row opens the agency's detail page and answers "is there
 * something to decide here?" without opening it: the chips are the inputs to
 * the decisions, and a chip that is off is a reason to look rather than a
 * reason to reject.
 */
export function AgencyList({
  agencies,
  linkParams,
}: {
  agencies: AgencyReviewItem[];
  /** The list's own filter and search, carried to the detail page and back. */
  linkParams: string;
}) {
  const t = useTranslations('dashboard.agencies');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {agencies.map((agency) => (
        <li key={agency.id}>
          <Link
            href={`/dashboard/agencies/${agency.id}${linkParams ? `?${linkParams}` : ''}`}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 outline-none transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary lg:p-5"
          >
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate font-semibold text-slate-900">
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
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                    {t('list.noOwner')}
                  </span>
                )}
              </div>

              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-slate-500">
                <span>
                  {t('list.registered', {
                    time: format.relativeTime(new Date(agency.createdAt), now),
                  })}
                </span>
                {agency.owner && (
                  <>
                    <span aria-hidden>·</span>
                    <span>{t('list.owner', { name: agency.owner })}</span>
                  </>
                )}
                {agency.phone && (
                  <>
                    <span aria-hidden>·</span>
                    <span dir="ltr">{agency.phone}</span>
                  </>
                )}
              </p>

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
                {/* Carried on the row: once a site is decided on it leaves the
                    website queue, and this chip is how an operator finds it
                    again from any other filter. */}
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

            <RowAction decidable={hasOpenDecision(agency)} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Reads «بررسی» whenever *something* here is undecided — an unreviewed website
 * counts, because in the website queue every row belongs to an agency whose own
 * status was settled long ago, and «مشاهده» would tell the operator there is
 * nothing to do on the one screen where there is.
 */
function RowAction({ decidable }: { decidable: boolean }) {
  const t = useTranslations('dashboard.agencies');
  return (
    <span
      className={cn(
        'inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-[13px] font-medium',
        decidable ? 'bg-primary text-primary-ink' : 'text-slate-600',
      )}
    >
      {decidable ? t('list.review') : t('list.view')}
      <IconChevronLeft aria-hidden className="size-4 ltr:hidden" />
      <IconChevronRight aria-hidden className="size-4 rtl:hidden" />
    </span>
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
