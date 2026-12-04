'use client';

import { RootLayout } from '@/components/layout/layout.component.root';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { IconMapSearch, IconX } from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { TOURS_PAGE_SIZE, usePublicTours } from './tours.api';
import { DestinationQuery } from './tours.component.destination-search';
import { TourCard, TourCardSkeleton } from './tours.component.card';
import {
  DepartureWindow,
  TourFilters,
  departureWindowToFilter,
} from './tours.component.filters';
import { TourImage } from './tours.component.image';
import {
  PublicTour,
  tourDestinationLabel,
  tourDestinationToneKey,
} from './tours.types';

/**
 * monno's traveler homepage: a searchable directory of agency tours.
 * Search and browse are the entry experience rather than a second page behind
 * marketing content. Booking remains a direct conversation with the agency.
 *
 * UX follows Airbnb (search bar → destination row → photo grid); the visual
 * style follows Rappi (pills, soft shadows, large radii). See
 * `DESIGN_LANGUAGE.md` §"Brand and design references".
 */
export function ToursDirectoryPage() {
  return (
    <Suspense fallback={<ToursPageFallback />}>
      <ToursBrowser />
    </Suspense>
  );
}

const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4';

function ToursBrowser() {
  const t = useTranslations('tours.browse');
  const format = useFormatter();
  const searchParams = useSearchParams();
  const resultsRef = useRef<HTMLElement>(null);
  const initialDestination = searchParams.get('destination') ?? '';
  const initialCityId = searchParams.get('destinationCityId');
  const initialCountryId = searchParams.get('destinationCountryId');

  const [destination, setDestination] = useState<DestinationQuery>({
    text: initialDestination,
    ...(initialCityId
      ? { cityId: Number(initialCityId) }
      : initialCountryId
        ? { countryId: Number(initialCountryId) }
        : {}),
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
        : destination.countryId
          ? { destinationCountryId: destination.countryId }
          : { destination: debouncedText.trim() || undefined }),
      ...departureWindowToFilter(window),
      limit: TOURS_PAGE_SIZE,
      offset: page * TOURS_PAGE_SIZE,
    }),
    [debouncedText, destination.cityId, destination.countryId, window, page],
  );

  const { data, error, isLoading, refresh } = usePublicTours(filters);
  const pageCount = data ? Math.ceil(data.total / TOURS_PAGE_SIZE) : 0;

  const changeDestination = (value: DestinationQuery) => {
    setDestination(value);
    setPage(0);
  };

  const changeWindow = (value: DepartureWindow) => {
    setWindow(value);
    setPage(0);
  };

  const hasFilters = !!destination.text.trim() || window !== 'any';

  const showResults = () =>
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <RootLayout>
      <div className="bg-white">
        {/* Compact, centred search band (Airbnb): the page's job is the
            results, so the band stays short and its edge marks where
            browsing starts. */}
        <section className="border-b border-line bg-gradient-to-b from-surface-soft to-white">
          <div className="container mx-auto max-w-6xl px-4 pb-5 pt-6 sm:px-6 sm:pb-6 sm:pt-8 md:px-8">
            <header className="text-center">
              <h1 className="text-[1.5rem] font-black leading-tight tracking-[-0.03em] text-brand-ink sm:text-[1.875rem]">
                {t('heading')}{' '}
                {/* Kept whole, so a narrow screen breaks before it, not inside. */}
                <span className="inline-block text-primary-600">
                  {t('headingAccent')}
                </span>
              </h1>
              <p className="mx-auto mt-1 hidden max-w-2xl text-[14px] leading-6 text-slate-600 sm:block">
                {t('body')}
              </p>
            </header>

            <div className="mx-auto mt-5 max-w-3xl">
              <TourFilters
                destination={destination}
                onDestinationChange={changeDestination}
                window={window}
                onWindowChange={changeWindow}
                onShowResults={showResults}
              />
            </div>
          </div>
        </section>

        <DestinationRow
          selected={destination}
          onSelect={changeDestination}
        />

        <section
          ref={resultsRef}
          aria-labelledby="tour-results-heading"
          className="container mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 pt-7 sm:px-6 md:px-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <h2
              id="tour-results-heading"
              className="text-[1.375rem] font-extrabold tracking-[-0.02em] text-brand-ink"
            >
              {data
                ? data.total > 0
                  ? t('resultsHeading', { count: data.total })
                  : t('noResults')
                : t('resultsHeadingLoading')}
            </h2>

            {/* The search's effect, restated where the results start, so the
                list reads as the answer to what was just asked. */}
            {hasFilters && (
              <ul
                aria-label={t('activeFiltersAria')}
                className="flex flex-wrap items-center gap-2"
              >
                {destination.text.trim() && (
                  <FilterChip
                    label={destination.text.trim()}
                    removeLabel={t('removeFilter', {
                      label: destination.text.trim(),
                    })}
                    onRemove={() => changeDestination({ text: '' })}
                  />
                )}
                {window !== 'any' && (
                  <FilterChip
                    label={t(`departure.${window}`)}
                    removeLabel={t('removeFilter', {
                      label: t(`departure.${window}`),
                    })}
                    onRemove={() => changeWindow('any')}
                  />
                )}
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      changeDestination({ text: '' });
                      changeWindow('any');
                    }}
                    className="rounded-full px-2 py-1 text-[13px] font-semibold text-primary-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t('clearFilters')}
                  </button>
                </li>
              </ul>
            )}
          </div>

          <div className="mt-5">
            {isLoading ? (
              <div className={GRID}>
                {Array.from({ length: 8 }).map((_, index) => (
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
                <div className={GRID}>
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
              className="mt-12 flex flex-wrap items-center justify-center gap-2"
            >
              {Array.from({ length: pageCount }).map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => {
                    setPage(index);
                    showResults();
                  }}
                  aria-current={page === index ? 'page' : undefined}
                  aria-label={t('pageAria', { page: index + 1 })}
                  className={cn(
                    'size-10 rounded-full text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                    page === index
                      ? 'bg-primary text-primary-ink shadow-sm'
                      : 'bg-white text-slate-600 ring-1 ring-line hover:bg-canvas hover:text-brand-ink',
                  )}
                >
                  {format.number(index + 1, 'integer')}
                </button>
              ))}
            </nav>
          )}
        </section>
      </div>
    </RootLayout>
  );
}

function FilterChip({
  label,
  removeLabel,
  onRemove,
}: {
  label: string;
  removeLabel: string;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-center gap-1 rounded-full bg-primary-50 py-1 pe-1 ps-3 text-[13px] font-semibold text-primary-800 ring-1 ring-primary-200">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="flex size-6 items-center justify-center rounded-full transition-colors hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <IconX size={14} stroke={2.4} aria-hidden />
      </button>
    </li>
  );
}

interface DestinationTile {
  /** `city:<id>` or `country:<id>` for a resolved place, `text:<wording>` otherwise. */
  key: string;
  /** Set only for a resolved place; a text tile filters by search instead. */
  cityId?: number;
  countryId?: number;
  label: string;
  image?: string;
  toneKey: string;
  count: number;
}

/**
 * Airbnb's category row, filled from the listing itself: the destinations
 * that currently have the most tours. Nothing here is curated or invented — a
 * destination appears only while tours for it are listed, and the row hides
 * itself when there are too few to be worth a row.
 *
 * Resolved places group by city and filter by it. A tour resolved only to a
 * country makes a country tile, which filters by country, so it counts every
 * listed tour in that country. Tours whose destination has not been resolved
 * yet still count, grouped by the agency's own wording and filtering by text
 * search — the same match the search box makes.
 */
function DestinationRow({
  selected,
  onSelect,
}: {
  selected: DestinationQuery;
  onSelect: (value: DestinationQuery) => void;
}) {
  const t = useTranslations('tours.browse');
  const locale = useLocale();
  const { data } = usePublicTours({ limit: 48 });

  const tiles = useMemo(
    () => (data ? destinationTiles(data.items, locale) : []),
    [data, locale],
  );

  if (tiles.length < 3) return null;

  return (
    <section
      aria-labelledby="destinations-heading"
      className="container mx-auto max-w-6xl px-4 pt-6 sm:px-6 md:px-8"
    >
      <h2
        id="destinations-heading"
        className="text-[1.125rem] font-extrabold tracking-[-0.02em] text-brand-ink"
      >
        {t('destinationsHeading')}
      </h2>
      {/* Padded so the selected tile's offset ring is not clipped by the
          scroller, then pulled back so the tiles still align with the page. */}
      <ul className="-mx-4 mt-1.5 flex gap-3 overflow-x-auto border-b border-line px-4 pb-6 pt-2.5 [scrollbar-width:none] sm:-mx-2.5 sm:gap-4 sm:px-2.5">
        {tiles.map((tile) => {
          const isSelected = isTileSelected(tile, selected);
          return (
            <li key={tile.key} className="shrink-0">
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  onSelect(
                    isSelected
                      ? { text: '' }
                      : {
                          text: tile.label,
                          cityId: tile.cityId,
                          countryId: tile.countryId,
                        },
                  )
                }
                className="group flex w-20 flex-col items-center gap-2 rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:w-24"
              >
                <span
                  className={cn(
                    'relative block size-20 overflow-hidden rounded-[1.25rem] bg-slate-100 shadow-[0_6px_18px_-10px_rgb(32_28_29/0.35)] ring-offset-2 transition-shadow duration-200 sm:size-24',
                    isSelected ? 'ring-[3px] ring-primary' : 'group-hover:ring-2 group-hover:ring-line',
                  )}
                >
                  <TourImage
                    src={tile.image}
                    toneKey={tile.toneKey}
                    alt=""
                    iconClassName="size-7"
                    className="transition-transform duration-500 group-hover:scale-105"
                  />
                </span>
                <span className="text-center leading-tight">
                  <span
                    className={cn(
                      'block text-[13px] font-bold',
                      isSelected ? 'text-primary-700' : 'text-brand-ink',
                    )}
                  >
                    {tile.label}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {t('destinationTours', { count: tile.count })}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function destinationTiles(
  tours: PublicTour[],
  locale: string,
): DestinationTile[] {
  const tiles = new Map<string, DestinationTile>();
  for (const tour of tours) {
    const label = tourDestinationLabel(tour, locale)?.trim();
    if (!label) continue;
    const cityId = tour.place?.cityId ?? undefined;
    const countryId =
      cityId == null ? (tour.place?.countryId ?? undefined) : undefined;
    const key =
      cityId != null
        ? `city:${cityId}`
        : countryId != null
          ? `country:${countryId}`
          : `text:${normalize(label)}`;
    const tile = tiles.get(key);
    if (tile) {
      tile.count += 1;
      tile.image ??= tour.images?.[0];
    } else {
      tiles.set(key, {
        key,
        cityId,
        countryId,
        label,
        image: tour.images?.[0],
        toneKey: tourDestinationToneKey(tour) ?? label,
        count: 1,
      });
    }
  }
  // A country tile shows what picking it shows: the tours in its cities too.
  for (const tile of tiles.values()) {
    if (tile.countryId == null) continue;
    tile.count = tours.filter(
      (tour) => tour.place?.countryId === tile.countryId,
    ).length;
  }
  return [...tiles.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

function isTileSelected(
  tile: DestinationTile,
  selected: DestinationQuery,
): boolean {
  if (tile.cityId != null) return tile.cityId === selected.cityId;
  if (tile.countryId != null) return tile.countryId === selected.countryId;
  return (
    selected.cityId == null &&
    selected.countryId == null &&
    normalize(selected.text) === normalize(tile.label)
  );
}

const normalize = (text: string) => text.trim().toLocaleLowerCase();

function ToursPageFallback() {
  return (
    <RootLayout>
      <div className="bg-white">
        <div className="container mx-auto max-w-6xl px-4 py-16 sm:px-6 md:px-8">
          <div className={GRID}>
            {Array.from({ length: 8 }).map((_, index) => (
              <TourCardSkeleton key={index} />
            ))}
          </div>
        </div>
      </div>
    </RootLayout>
  );
}
