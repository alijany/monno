'use client';

import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { IconMapSearch } from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { TourCard, TourCardSkeleton } from '../tours/tours.component.card';
import {
  StorefrontFilterChips,
  StorefrontFilterSheet,
} from './storefront.component.filters';
import {
  StorefrontDepartureWindow,
  StorefrontFilters,
  StorefrontOrigin,
  StorefrontPriceBounds,
  StorefrontToursResponse,
} from './storefront.types';
import {
  DEFAULT_STOREFRONT_FILTERS,
  departureToFor,
  hasActiveFilters,
  storefrontToursPath,
} from './storefront.util';

/**
 * Below this many tours a filter cannot narrow anything worth narrowing, so
 * the bar stays away until the list is long enough to need it.
 */
const MIN_TOURS_FOR_FILTERS = 4;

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
  const [prices, setPrices] = useState<StorefrontPriceBounds>({});
  const [page, setPage] = useState(1);
  const top = useRef<HTMLDivElement>(null);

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
  const priceRange = data?.priceRange ?? initial.priceRange ?? null;
  const pageCount = data ? Math.ceil(data.total / pageSize) : 0;
  // A partner may turn filters off; they also wait for a list long enough to
  // need them, and stay while one is set so it can be cleared.
  const filtersShown =
    showFilters && (initial.total >= MIN_TOURS_FOR_FILTERS || filtered);

  const reset = () => {
    setWhen('any');
    setDepartureTo(undefined);
    setOrigin(undefined);
    setPrices({});
    setPage(1);
  };

  // Stable, so a pending typed price is not restarted by every render.
  const onPrice = useCallback((next: StorefrontPriceBounds) => {
    setPrices(next);
    setPage(1);
  }, []);

  const filterProps = {
    values: { when, origin, price: prices },
    origins,
    priceRange,
    onWhen: (next: StorefrontDepartureWindow) => {
      setWhen(next);
      setDepartureTo(departureToFor(next));
      setPage(1);
    },
    onOrigin: (next: number | undefined) => {
      setOrigin(next);
      setPage(1);
    },
    onPrice,
  };

  return (
    <div ref={top} className="flex scroll-mt-24 flex-col gap-4">
      {filtersShown ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StorefrontFilterChips {...filterProps} />
            <StorefrontFilterSheet
              {...filterProps}
              activeCount={activeCount}
              total={data?.total}
              onReset={reset}
            />

            <div className="flex items-center gap-1 text-sm">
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
        </div>
      ) : (
        initial.total > 1 && (
          <p className="text-sm font-medium text-slate-600">
            {tb('resultCount', { count: initial.total })}
          </p>
        )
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
