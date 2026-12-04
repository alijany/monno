'use client';

import { Link } from '@/i18n/i18n.navigation';
import { DataView, Pagination } from '@/ui/molecules';
import { IconExternalLink } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useUnmatchedTourOptions } from './hotels.api';
import { HotelPlace } from './hotels.component.list';
import { HOTEL_MATCH_REASONS, HotelMatchReason, UnmatchedTourOption } from './hotels.types';

const PAGE_SIZE = 20;

/**
 * Crawled tour options the catalog could not link
 * (docs/engine/tour-variants-and-pricing.md §Crawl matching). Each row keeps the
 * text the agency's site printed, so the admin can add it as a reviewed
 * spelling or fix the tour's destination; the next crawl then links the
 * option in place.
 */
export function CrawledOptionsPanel() {
  const t = useTranslations('dashboard.hotels.crawled');
  const [reason, setReason] = useState<HotelMatchReason>();
  const [page, setPage] = useState(0);
  const { data, error, isLoading, refresh } = useUnmatchedTourOptions({
    reason,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });

  return (
    <div className="flex grow flex-col gap-4 overflow-auto">
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <Link href="/dashboard/hotels" className="text-sm font-medium text-primary underline">
          {t('back')}
        </Link>
        <h1 className="mt-2 text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{t('intro')}</p>
      </header>

      <section className="space-y-4 rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-72">
            <label htmlFor="crawled-reason-filter" className="sr-only">
              {t('reasonFilter')}
            </label>
            <select
              id="crawled-reason-filter"
              className="min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              value={reason ?? ''}
              onChange={(event) => {
                setReason((event.target.value || undefined) as HotelMatchReason | undefined);
                setPage(0);
              }}
            >
              <option value="">{t('anyReason')}</option>
              {HOTEL_MATCH_REASONS.map((value) => (
                <option key={value} value={value}>
                  {t(`reasons.${value}.label`)}
                </option>
              ))}
            </select>
          </div>
          {data && (
            <p className="text-sm text-slate-500">{t('results', { count: data.total })}</p>
          )}
        </div>

        <DataView
          data={data}
          error={error}
          isLoading={isLoading}
          isEmpty={(loaded) => !loaded?.items.length}
          emptyMessage={t(reason ? 'filteredEmpty' : 'empty')}
          errorTitle={t('dataError.title')}
          errorMessage={t('dataError.message')}
          retryText={t('dataError.retry')}
          onRetry={refresh}
        >
          {data && (
            <>
              <ul className="divide-y divide-line">
                {data.items.map((option) => (
                  <CrawledOption key={option.variantId} option={option} />
                ))}
              </ul>
              <div className="pt-6">
                <Pagination
                  itemPerPage={PAGE_SIZE}
                  page={page + 1}
                  totalCount={data.total}
                  onNavigate={(next) => {
                    setPage(next - 1);
                    return '#';
                  }}
                />
              </div>
            </>
          )}
        </DataView>
      </section>
    </div>
  );
}

function CrawledOption({ option }: { option: UnmatchedTourOption }) {
  const t = useTranslations('dashboard.hotels.crawled');
  const format = useFormatter();
  const { tour } = option;

  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-slate-500">{t('sourceText')}</p>
          <p className="font-semibold text-slate-900">
            {option.hotelText ? <bdi>{option.hotelText}</bdi> : t('noHotelText')}
            {option.roomBasis && (
              <span className="font-normal text-slate-500">
                {' · '}
                <bdi>{option.roomBasis}</bdi>
              </span>
            )}
          </p>
        </div>
        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-100">
          {t(`reasons.${option.reason}.label`)}
        </span>
      </div>
      <p className="text-sm leading-6 text-slate-600">{t(`reasons.${option.reason}.hint`)}</p>

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('tour')}</dt>
          <dd className="text-slate-800">
            {tour.sourceUrl ? (
              <a
                href={tour.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary underline"
              >
                <bdi>{tour.title ?? t('untitled', { id: tour.id })}</bdi>
                <IconExternalLink className="size-4 shrink-0" aria-hidden />
                <span className="sr-only">{t('opensSource')}</span>
              </a>
            ) : (
              <bdi>{tour.title ?? t('untitled', { id: tour.id })}</bdi>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('agency')}</dt>
          <dd className="text-slate-800">
            <bdi>{option.agency.name}</bdi>
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('destination')}</dt>
          <dd className="text-slate-800">
            {tour.destination ? <bdi>{tour.destination}</bdi> : t('noDestination')}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('city')}</dt>
          <dd className="text-slate-800">
            {option.city ? <HotelPlace hotel={{ city: option.city }} /> : t('noCity')}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('seenAt')}</dt>
          <dd className="text-slate-800">
            {format.dateTime(new Date(option.sourceSeenAt), 'short')}
          </dd>
        </div>
      </dl>
    </li>
  );
}
