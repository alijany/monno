'use client';

import { RootLayout } from '@/components/layout/layout.component.root';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { IconMapSearch } from '@tabler/icons-react';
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
 * The B2C face (E7-1): tours from onboarded agencies, browsable by anyone.
 *
 * This page is the argument the B2B pitch makes — an agency's tours, listed
 * and current, sending travelers to them. Which is why freshness and honest
 * unknowns are surfaced rather than smoothed over.
 */
export default function PublicToursPage() {
  // `useSearchParams` needs a Suspense boundary above it in the App Router.
  return (
    <Suspense fallback={<ToursPageFallback />}>
      <ToursBrowser />
    </Suspense>
  );
}

function ToursBrowser() {
  // The landing's hero search lands here as ?destination=… (free text) or
  // ?destinationCityId=… once the hero has resolved the chip to a place.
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

  // Typing shouldn't fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedText(destination.text), 350);
    return () => clearTimeout(timer);
  }, [destination.text]);

  // Any filter change invalidates the current page number.
  useEffect(
    () => setPage(0),
    [debouncedText, destination.cityId, window],
  );

  const filters = useMemo(
    () => ({
      // A picked place wins: it matches on the resolved city, so it also finds
      // tours whose agency spelled the destination differently. Plain text
      // stays the fallback, which is what keeps unresolved tours findable.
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
      <section className="relative overflow-hidden pb-16 pt-6 sm:pt-10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(circle_at_75%_0%,rgba(1,107,255,0.10),transparent_60%),radial-gradient(circle_at_15%_10%,rgba(244,63,94,0.08),transparent_55%)]"
        />

        <div className="container relative mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <header className="max-w-2xl py-8 sm:py-12">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/70 px-3 py-1 text-[11px] text-slate-500 backdrop-blur">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
              اطلاعات مستقیم از آژانس‌های همکار
            </span>
            <h1 className="mt-4 text-2xl font-black leading-snug text-slate-900 sm:text-4xl">
              تورهای فعال، با قیمت و ظرفیت{' '}
              <span className="bg-gradient-to-l from-primary to-indigo-500 bg-clip-text text-transparent">
                به‌روز
              </span>
            </h1>
            <p className="mt-3 text-[13px] leading-relaxed text-slate-500 sm:text-base">
              هر تور را آژانس برگزارکننده ثبت و تایید می‌کند. برای رزرو مستقیم با
              خود آژانس تماس می‌گیرید — ما واسطه‌ی فروش نیستیم.
            </p>
          </header>

          <TourFilters
            destination={destination}
            onDestinationChange={setDestination}
            window={window}
            onWindowChange={setWindow}
            resultCount={data?.total}
          />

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
                errorTitle="تورها بارگذاری نشد"
                errorMessage="ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید."
                emptyMessage="با این فیلترها توری پیدا نشد. مقصد دیگری را امتحان کنید."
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
              aria-label="صفحه‌بندی تورها"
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
                  className={cn(
                    'size-9 rounded-xl text-[12px] font-medium transition',
                    page === index
                      ? 'bg-primary text-white shadow-md shadow-primary/25'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                  )}
                >
                  {(index + 1).toLocaleString('fa-IR')}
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
          {Array.from({ length: 3 }).map((_, index) => (
            <TourCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </RootLayout>
  );
}
