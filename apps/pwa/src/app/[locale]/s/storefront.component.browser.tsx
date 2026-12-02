'use client';

import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import {
  IconAdjustmentsHorizontal,
  IconChevronDown,
  IconMapSearch,
} from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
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

/**
 * One filter: a boxed field on a phone, a segment of the pill bar from `md`.
 * Inputs are 16px on phones, or iOS zooms the page on focus.
 */
const SEGMENT =
  'relative flex min-w-0 flex-col justify-center rounded-2xl border border-line px-4 py-2 transition-colors duration-200 focus-within:ring-2 focus-within:ring-primary md:rounded-full md:border-0 md:px-6 md:py-1.5 md:hover:bg-canvas';
const SEGMENT_LABEL = 'text-xs font-bold leading-5 text-brand-ink';
const FIELD =
  'w-full min-w-0 appearance-none bg-transparent py-0.5 text-base text-slate-700 placeholder:text-slate-500 focus:outline-none md:text-sm';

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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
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
  const activeCount = [departureTo, origin, prices.min, prices.max].filter(
    (value) => value !== undefined,
  ).length;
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
    <div ref={top} className="flex scroll-mt-24 flex-col gap-4">
      {showFilters && (initial.total > 0 || filtered) && (
        <div>
          {/* Collapsed on a phone, so the tours are not a screen below. */}
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            className="flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-brand-ink ring-1 ring-line transition-colors duration-200 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          >
            <IconAdjustmentsHorizontal size={18} aria-hidden />
            {t('filters.toggle')}
            {activeCount > 0 && (
              <span className="flex size-5 items-center justify-center rounded-full bg-storefront-accent text-xs text-white">
                {format.number(activeCount, 'integer')}
              </span>
            )}
          </button>

          <div
            id={filtersId}
            role="group"
            aria-label={t('filters.aria')}
            className={cn(
              'mt-3 gap-2.5 md:mt-0 md:grid md:grid-cols-[1fr_1fr_1.3fr] md:gap-1 md:rounded-full md:border md:border-line md:bg-white md:p-1.5 md:shadow-lift',
              filtersOpen ? 'grid' : 'hidden',
            )}
          >
            <label className={SEGMENT}>
              <span className={SEGMENT_LABEL}>{t('filters.when')}</span>
              <select
                value={when}
                onChange={(event) => {
                  const next = event.target.value as StorefrontDepartureWindow;
                  setWhen(next);
                  setDepartureTo(departureToFor(next));
                  setPage(1);
                }}
                className={cn(FIELD, 'cursor-pointer pe-6')}
              >
                {STOREFRONT_WINDOWS.map((window) => (
                  <option key={window} value={window}>
                    {tb(`departure.${window}`)}
                  </option>
                ))}
              </select>
              <SelectChevron />
            </label>

            <label className={SEGMENT}>
              <span className={SEGMENT_LABEL}>{t('filters.origin')}</span>
              <select
                value={origin ? String(origin) : ''}
                onChange={(event) => {
                  setOrigin(
                    event.target.value ? Number(event.target.value) : undefined,
                  );
                  setPage(1);
                }}
                className={cn(FIELD, 'cursor-pointer pe-6')}
              >
                <option value="">{t('filters.originAny')}</option>
                {origins.map((city) => (
                  <option key={city.cityId} value={city.cityId}>
                    {locale === 'fa' ? (city.nameFa ?? city.nameEn) : city.nameEn}
                  </option>
                ))}
              </select>
              <SelectChevron />
            </label>

            <div className={SEGMENT}>
              <span aria-hidden className={SEGMENT_LABEL}>
                {t('filters.price')}
              </span>
              <div className="flex items-center gap-2">
                <input
                  value={priceMinText}
                  onChange={(event) => setPriceMinText(event.target.value)}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={t('filters.from')}
                  aria-label={t('filters.priceMin')}
                  className={FIELD}
                />
                <span aria-hidden className="text-slate-400">
                  –
                </span>
                <input
                  value={priceMaxText}
                  onChange={(event) => setPriceMaxText(event.target.value)}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={t('filters.to')}
                  aria-label={t('filters.priceMax')}
                  className={FIELD}
                />
              </div>
            </div>
          </div>

          <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm">
            <p className="font-medium text-slate-600" aria-live="polite">
              {data
                ? data.total > 0
                  ? tb('resultCount', { count: data.total })
                  : tb('noResults')
                : ' '}
            </p>
            {filtered && (
              <button
                type="button"
                onClick={reset}
                className="min-h-11 rounded-full px-3 font-bold text-storefront-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t('filters.reset')}
              </button>
            )}
          </div>
        </div>
      )}

      {isLoading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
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
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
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
                'size-11 rounded-full text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                page === index + 1
                  ? 'bg-storefront-accent text-white'
                  : 'bg-white text-slate-600 ring-1 ring-line hover:bg-canvas hover:text-brand-ink',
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

function SelectChevron() {
  return (
    <IconChevronDown
      size={16}
      stroke={2}
      aria-hidden
      className="pointer-events-none absolute bottom-3 end-4 text-slate-500 md:end-6"
    />
  );
}
