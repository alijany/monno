'use client';

import { RootLayout } from '@/components/layout/layout.component.root';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { IconMapSearch } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { TOURS_PAGE_SIZE, usePublicTours } from './tours.api';
import { DestinationQuery } from './tours.component.destination-search';
import { TourCard, TourCardSkeleton } from './tours.component.card';
import {
  DepartureWindow,
  TourFilters,
  departureWindowToFilter,
} from './tours.component.filters';

/**
 * Veravoy's traveler homepage: a searchable directory of agency tours.
 * Search and browse are the entry experience rather than a second page behind
 * marketing content. Booking remains a direct conversation with the agency.
 */
export function ToursDirectoryPage() {
  return (
    <Suspense fallback={<ToursPageFallback />}>
      <ToursBrowser />
    </Suspense>
  );
}

function ToursBrowser() {
  const t = useTranslations('tours.browse');
  const format = useFormatter();
  const searchParams = useSearchParams();
  const initialDestination = searchParams.get('destination') ?? '';
  const initialCityId = searchParams.get('destinationCityId');

  const [destination, setDestination] = useState<DestinationQuery>({
    text: initialDestination,
    cityId: initialCityId ? Number(initialCityId) : undefined,
  });
  const [debouncedText, setDebouncedText] = useState(initialDestination);
  const [window, setWindow] = useState<DepartureWindow>('any');
  const [page, setPage] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedText(destination.text), 350);
    return () => clearTimeout(timer);
  }, [destination.text]);

  const filters = useMemo(
    () => ({
      ...(destination.cityId
        ? { destinationCityId: destination.cityId }
        : { destination: debouncedText.trim() || undefined }),
      ...departureWindowToFilter(window),
      limit: TOURS_PAGE_SIZE,
      offset: page * TOURS_PAGE_SIZE,
    }),
    [debouncedText, destination.cityId, window, page],
  );

  const { data, error, isLoading, refresh } = usePublicTours(filters);
  const pageCount = data ? Math.ceil(data.total / TOURS_PAGE_SIZE) : 0;

  return (
    <RootLayout>
      <section className="pb-14 pt-7 sm:pb-16 sm:pt-10">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <div className="border-b border-line pb-7 sm:pb-8">
            <header className="max-w-3xl">
              <h1 className="text-[2rem] font-black leading-[1.2] tracking-[-0.035em] text-brand-ink sm:text-[2.5rem]">
                {t('heading')}{' '}
                <span className="text-primary-700">{t('headingAccent')}</span>
              </h1>
              <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-500 sm:text-[14px]">
                {t('body')}
              </p>
            </header>

            <div className="mt-5 rounded-2xl border border-line bg-white p-2.5 shadow-lift sm:p-3">
              <TourFilters
                destination={destination}
                onDestinationChange={(value) => {
                  setDestination(value);
                  setPage(0);
                }}
                window={window}
                onWindowChange={(value) => {
                  setWindow(value);
                  setPage(0);
                }}
                resultCount={data?.total}
              />
            </div>
          </div>

          <div className="mt-5">
            {isLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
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
                errorTitle={t('errorTitle')}
                errorMessage={t('errorMessage')}
                emptyMessage={t('emptyMessage')}
                emptyIcon={<IconMapSearch className="size-8 text-slate-300" />}
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {data?.items.map((tour) => (
                    <TourCard key={tour.id} tour={tour} />
                  ))}
                </div>
              </DataView>
            )}
          </div>

          {pageCount > 1 && (
            <nav
              aria-label={t('paginationAria')}
              className="mt-8 flex flex-wrap items-center justify-center gap-1.5"
            >
              {Array.from({ length: pageCount }).map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => {
                    setPage(index);
                    globalThis.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-current={page === index ? 'page' : undefined}
                  aria-label={t('pageAria', { page: index + 1 })}
                  className={cn(
                    'size-9 rounded-lg border text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                    page === index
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
      </section>
    </RootLayout>
  );
}

function ToursPageFallback() {
  return (
    <RootLayout>
      <div className="container mx-auto max-w-6xl px-4 py-16 sm:px-6 md:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <TourCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </RootLayout>
  );
}
