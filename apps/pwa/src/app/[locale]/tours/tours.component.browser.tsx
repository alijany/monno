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
      <section className="relative overflow-hidden pb-16 pt-4 sm:pt-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(circle_at_82%_0%,rgba(1,107,255,0.09),transparent_55%),radial-gradient(circle_at_12%_10%,rgba(244,63,94,0.06),transparent_50%)]"
        />

        <div className="container relative mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <div className="overflow-visible rounded-3xl border border-slate-200/80 bg-white/90 shadow-[0_24px_70px_-45px_rgba(15,23,42,0.45)] backdrop-blur sm:rounded-[2rem]">
            <header className="max-w-3xl px-5 pb-7 pt-8 sm:px-8 sm:pb-8 sm:pt-10">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/[0.08] px-3 py-1 text-[11px] font-medium text-primary ring-1 ring-primary/15">
                <span className="size-1.5 rounded-full bg-primary" />
                {t('eyebrow')}
              </span>
              <h1 className="mt-4 text-3xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
                {t('heading')}{' '}
                <span className="text-primary">{t('headingAccent')}</span>
              </h1>
              <p className="mt-3 max-w-2xl text-[13px] leading-7 text-slate-500 sm:text-[15px]">
                {t('body')}
              </p>
            </header>

            <div className="border-t border-slate-100 bg-slate-50/70 p-3 sm:p-4">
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

          <div className="mt-6">
            {isLoading ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
              className="mt-10 flex flex-wrap items-center justify-center gap-2"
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
                    'size-9 rounded-xl text-[12px] font-medium transition',
                    page === index
                      ? 'bg-primary text-white shadow-md shadow-primary/25'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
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
      <div className="container mx-auto max-w-6xl px-4 py-24 sm:px-6 md:px-8">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <TourCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </RootLayout>
  );
}
