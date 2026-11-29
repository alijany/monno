'use client';

import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { IconMapSearch } from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { TourCard, TourCardSkeleton } from '../tours/tours.component.card';
import {
  StorefrontDepartureWindow,
  StorefrontFilters,
  StorefrontOrigin,
  StorefrontToursResponse,
} from './storefront.types';
import {
  DEFAULT_STOREFRONT_FILTERS,
  STOREFRONT_WINDOWS,
  departureToFor,
  hasActiveFilters,
  parsePrice,
  storefrontToursPath,
} from './storefront.util';

const fieldClass =
  'min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-slate-800 transition-colors duration-200 focus:outline-none focus:ring-1 focus:ring-primary';

/**
 * A storefront's selected tours with the four filters (E10-4), as a page's
 * TourGrid block configures it (E10-6): `pageSize` tours per page, and the
 * filters only when `showFilters` is on.
 *
 * The server renders the first unfiltered page and hands it over as
 * `initial`, so the HTML already lists the tours; filtering then reads the
 * public API from the browser through the shared fetcher, like the main
 * directory. That read goes to `NEXT_PUBLIC_API_URL`, which must be an
 * absolute URL for storefronts — relative to a storefront host, `/api/v1`
 * would reach the PWA rather than the API.
 */
export function StorefrontToursBrowser({
  slug,
  displayName,
  initial,
  pageSize,
  showFilters,
}: {
  slug: string;
  displayName: string;
  initial: StorefrontToursResponse;
  pageSize: number;
  showFilters: boolean;
}) {
  const t = useTranslations('storefront');
  const tb = useTranslations('tours.browse');
  const format = useFormatter();
  const locale = useLocale();

  const [when, setWhen] = useState<StorefrontDepartureWindow>('any');
  const [departureTo, setDepartureTo] = useState<string | undefined>();
  const [origin, setOrigin] = useState<number | undefined>();
  const [priceMinText, setPriceMinText] = useState('');
  const [priceMaxText, setPriceMaxText] = useState('');
  const [prices, setPrices] = useState<{ min?: number; max?: number }>({});
  const [page, setPage] = useState(1);
  const top = useRef<HTMLDivElement>(null);

  // Typed prices wait for a pause, so each keystroke is not a request.
  useEffect(() => {
    const timer = setTimeout(() => {
      setPrices({ min: parsePrice(priceMinText), max: parsePrice(priceMaxText) });
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [priceMinText, priceMaxText]);

  const filters: StorefrontFilters = useMemo(
    () => ({
      departureTo,
      origin,
      priceMin: prices.min,
      priceMax: prices.max,
      page,
    }),
    [departureTo, origin, prices, page],
  );
  const filtered = hasActiveFilters(filters);
  const initialKey = storefrontToursPath(
    slug,
    locale,
    DEFAULT_STOREFRONT_FILTERS,
    pageSize,
  );
  const key = storefrontToursPath(slug, locale, filters, pageSize);

  const { data, error, isLoading, refresh } = useSwrHelper(
    useSWR<StorefrontToursResponse>(key, fetcher, {
      // Only the request the server already answered starts from its data.
      fallbackData: key === initialKey ? initial : undefined,
      keepPreviousData: true,
    }),
  );
  // Choices come from the whole listing, so they never shrink to the result.
  const origins: StorefrontOrigin[] = data?.origins ?? initial.origins;
  const pageCount = data ? Math.ceil(data.total / pageSize) : 0;

  const reset = () => {
    setWhen('any');
    setDepartureTo(undefined);
    setOrigin(undefined);
    setPriceMinText('');
    setPriceMaxText('');
    setPrices({});
    setPage(1);
  };

  return (
    <div ref={top} className="flex scroll-mt-4 flex-col gap-4">
      {showFilters && (initial.total > 0 || filtered) && (
        <div
          role="group"
          aria-label={t('filters.aria')}
          className="rounded-2xl border border-line bg-white p-3 shadow-lift sm:p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                {t('filters.when')}
              </span>
              <select
                value={when}
                onChange={(event) => {
                  const next = event.target.value as StorefrontDepartureWindow;
                  setWhen(next);
                  setDepartureTo(departureToFor(next));
                  setPage(1);
                }}
                className={fieldClass}
              >
                {STOREFRONT_WINDOWS.map((window) => (
                  <option key={window} value={window}>
                    {tb(`departure.${window}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                {t('filters.origin')}
              </span>
              <select
                value={origin ? String(origin) : ''}
                onChange={(event) => {
                  setOrigin(
                    event.target.value ? Number(event.target.value) : undefined,
                  );
                  setPage(1);
                }}
                className={fieldClass}
              >
                <option value="">{t('filters.originAny')}</option>
                {origins.map((city) => (
                  <option key={city.cityId} value={city.cityId}>
                    {locale === 'fa' ? (city.nameFa ?? city.nameEn) : city.nameEn}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                {t('filters.priceMin')}
              </span>
              <input
                value={priceMinText}
                onChange={(event) => setPriceMinText(event.target.value)}
                inputMode="numeric"
                autoComplete="off"
                dir="ltr"
                className={fieldClass}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-slate-700">
                {t('filters.priceMax')}
              </span>
              <input
                value={priceMaxText}
                onChange={(event) => setPriceMaxText(event.target.value)}
                inputMode="numeric"
                autoComplete="off"
                dir="ltr"
                className={fieldClass}
              />
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
            <p className="font-medium text-slate-500" aria-live="polite">
              {data
                ? data.total > 0
                  ? tb('resultCount', { count: data.total })
                  : tb('noResults')
                : ' '}
            </p>
            {filtered && (
              <button
                type="button"
                onClick={reset}
                className="min-h-11 rounded-lg px-2 font-semibold text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t('filters.reset')}
              </button>
            )}
          </div>
        </div>
      )}

      {isLoading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <TourCardSkeleton key={index} />
          ))}
        </div>
      ) : (
        <DataView
          data={data}
          error={error}
          isLoading={false}
          isEmpty={(value) => !value.items.length}
          onRetry={refresh}
          errorTitle={tb('errorTitle')}
          errorMessage={tb('errorMessage')}
          emptyMessage={
            filtered
              ? t('emptyFiltered')
              : t('empty', { name: `⁨${displayName}⁩` })
          }
          emptyIcon={<IconMapSearch className="size-8 text-slate-300" aria-hidden />}
        >
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data?.items.map((tour) => (
              <li key={tour.id}>
                <TourCard tour={tour} storefront />
              </li>
            ))}
          </ul>
        </DataView>
      )}

      {pageCount > 1 && (
        <nav
          aria-label={tb('paginationAria')}
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          {Array.from({ length: pageCount }).map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => {
                setPage(index + 1);
                // To this grid, not the page top: a page can hold blocks
                // above it, and more than one grid.
                top.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              aria-current={page === index + 1 ? 'page' : undefined}
              aria-label={tb('pageAria', { page: index + 1 })}
              className={cn(
                'size-11 rounded-lg border text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                page === index + 1
                  ? 'border-primary bg-primary text-primary-ink'
                  : 'border-line bg-white text-slate-600 hover:border-slate-300 hover:text-brand-ink',
              )}
            >
              {format.number(index + 1, 'integer')}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
