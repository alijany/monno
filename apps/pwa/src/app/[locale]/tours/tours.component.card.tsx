'use client';

import {
  capacityTones,
  formatStars,
  formatTourPrice,
} from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconArrowLeft,
  IconBuildingSkyscraper,
  IconCalendarEvent,
  IconMoon,
} from '@tabler/icons-react';
import { Link } from '@/i18n/i18n.navigation';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { TourImage } from './tours.component.image';
import {
  PublicTour,
  tourDestinationLabel,
  tourDestinationToneKey,
} from './tours.types';

/**
 * One tour in the public grid.
 *
 * The layout follows the order a traveler actually decides in: where → when →
 * what → how much → who. Price is the loudest element because in this market
 * it is the first filter; the agency is present but quiet, because the tour is
 * what's being browsed and the agency is who fulfils it.
 *
 * Sold-out tours are not hidden (founder decision, 2026-08-04) — they are
 * drained of colour and drop to the end of the grid, so the listing still
 * proves the data is live without wasting the traveler's attention.
 */
export function TourCard({ tour }: { tour: PublicTour }) {
  const t = useTranslations('tours.card');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const currencyName = useCurrencyFormatter();
  const destination = tourDestinationLabel(tour, locale);
  const price = formatTourPrice(tour, {
    amount: (value) => format.number(value, 'integer'),
    currency: currencyName,
  });
  const isFilled = tour.capacityStatus === 'filled';
  const departure = formatCardDate(
    tour.departureDate,
    tour.departureDateRaw,
    format,
  );
  const returning = formatCardDate(
    tour.returnDate,
    tour.returnDateRaw,
    format,
  );
  const dates =
    departure && returning
      ? t('dateRange', { departure, returning })
      : departure ?? returning;
  const nights =
    tour.nights == null ? undefined : t('nights', { count: tour.nights });
  const confirmedAt = formatConfirmedAt(tour.capacityConfirmedAt, format, now);
  const optionCount = tour.variants.length;
  const stars = formatStars(tour.hotelStars);
  const priceBasis =
    tour.priceBasis === 'per_person'
      ? t('priceBasis.perPerson')
      : tour.priceBasis === 'per_room'
        ? t('priceBasis.perRoom')
        : tour.priceBasis === 'total'
          ? t('priceBasis.total')
          : undefined;

  return (
    <Link
      href={`/tours/${tour.id}`}
      className="group block rounded-3xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <article
        className={cn(
          'flex h-full flex-col overflow-hidden rounded-3xl border bg-white transition-all duration-300',
          isFilled
            ? 'border-slate-200/70 shadow-sm'
            : 'border-slate-200/70 shadow-[0_18px_40px_-30px_rgba(15,23,42,0.45)] hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_28px_55px_-30px_rgba(15,23,42,0.5)]',
        )}
      >
        {/* ── Media: destination lives here, it's the strongest visual anchor ── */}
        <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
          <TourImage
            src={tour.images?.[0]}
            destination={destination}
            toneKey={tourDestinationToneKey(tour)}
            alt={t('imageAlt', { destination: destination ?? t('tour') })}
            className={cn(
              'transition-transform duration-700 group-hover:scale-105',
              isFilled && 'opacity-60 grayscale',
            )}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

          <span
            className={cn(
              'absolute top-3 start-3 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 backdrop-blur',
              capacityTones[tour.capacityStatus],
            )}
          >
            {t(`capacity.${tour.capacityStatus}`)}
          </span>

          {nights && (
            <span className="absolute top-3 end-3 flex items-center gap-1 rounded-full bg-slate-950/45 px-2.5 py-1 text-[11px] text-white backdrop-blur">
              <IconMoon size={13} stroke={1.75} />
              {nights}
            </span>
          )}

          <div className="absolute bottom-0 start-0 end-0 p-4">
            <h3 className="text-lg font-extrabold leading-tight text-white drop-shadow-sm">
              {destination ?? tour.title ?? t('tour')}
            </h3>
            {tour.origin && (
              <p className="mt-0.5 text-[11px] text-white/75">
                {t('flightFrom', { origin: tour.origin })}
              </p>
            )}
          </div>
        </div>

        {/* ── Body: the facts that decide a click ── */}
        <div className="flex flex-1 flex-col gap-2.5 p-4">
          {tour.title && destination && (
            <p className="line-clamp-2 text-[13px] font-medium leading-relaxed text-slate-700">
              {tour.title}
            </p>
          )}

          <dl className="space-y-1.5 text-[12px] text-slate-500">
            <div className="flex items-center gap-1.5">
              <IconCalendarEvent size={15} stroke={1.6} className="shrink-0" />
              <dd>
                {dates ? (
                  <span className="text-slate-700">{dates}</span>
                ) : (
                  // Explicit unknown — a date is never inferred.
                  <span className="text-slate-400">{t('unknownDate')}</span>
                )}
              </dd>
            </div>

            {(tour.hotelName || optionCount > 0) && (
              <div className="flex items-center gap-1.5">
                <IconBuildingSkyscraper
                  size={15}
                  stroke={1.6}
                  className="shrink-0"
                />
                <dd className="truncate text-slate-700">
                  {tour.hotelName ? (
                    <>
                      {tour.hotelName}
                      {stars && <span className="text-amber-500"> {stars}</span>}
                    </>
                  ) : (
                    t('hotelOptions', { count: optionCount })
                  )}
                </dd>
              </div>
            )}
          </dl>

          {/* ── Footer: price (loud) and who's selling (quiet) ── */}
          <div className="mt-auto flex items-end justify-between gap-3 border-t border-dashed border-slate-200 pt-3">
            <div className="min-w-0">
              {price.known ? (
                <>
                  {price.upperAmount && (
                    <span className="block text-[10px] text-slate-400">
                      {t('startsFrom')}
                    </span>
                  )}
                  <span
                    className={cn(
                      'flex items-baseline gap-1 font-extrabold',
                      isFilled ? 'text-slate-400' : 'text-slate-900',
                    )}
                  >
                    <span className="text-[17px] tracking-tight">
                      {price.amount}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {price.currency}
                    </span>
                  </span>
                  {priceBasis && (
                    <span className="block text-[10px] text-slate-400">
                      {priceBasis}
                    </span>
                  )}
                </>
              ) : (
                // A missing price is stated, never filled in with a number.
                <>
                  <span className="block text-[13px] font-semibold text-slate-500">
                    {t('unknownPrice')}
                  </span>
                  <span className="block text-[10px] text-slate-400">
                    {t('contactForPrice')}
                  </span>
                </>
              )}
            </div>

            <div className="shrink-0 text-end">
              <span className="block max-w-[9rem] truncate text-[11px] font-medium text-slate-600">
                {tour.agency.name}
              </span>
              {confirmedAt && (
                <span className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-emerald-600">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {t('confirmed', { relative: confirmedAt })}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Affordance: a quiet "view" row that wakes up on hover. */}
        <div
          className={cn(
            'flex items-center justify-between px-4 py-2.5 text-[11px] font-medium transition-colors',
            isFilled
              ? 'bg-slate-50 text-slate-400'
              : 'bg-slate-50 text-slate-500 group-hover:bg-primary group-hover:text-white',
          )}
        >
          <span>{isFilled ? t('viewDetails') : t('viewAndContact')}</span>
          <IconArrowLeft
            size={15}
            stroke={2}
            className="transition-transform group-hover:-translate-x-0.5"
          />
        </div>
      </article>
    </Link>
  );
}

function formatCardDate(
  iso: string | undefined,
  raw: string | undefined,
  format: ReturnType<typeof useFormatter>,
): string | undefined {
  if (!iso) return raw || undefined;
  return format.dateTime(new Date(iso), { day: 'numeric', month: 'long' });
}

function formatConfirmedAt(
  iso: string | undefined,
  format: ReturnType<typeof useFormatter>,
  now: Date,
): string | undefined {
  if (!iso) return undefined;
  const confirmedAt = new Date(iso);
  if (confirmedAt.getTime() > now.getTime()) return undefined;
  return format.relativeTime(confirmedAt, now);
}

/** Grid-shaped skeleton — keeps the page from jumping while SWR loads. */
export function TourCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white">
      <div className="aspect-[4/3] animate-pulse bg-slate-200/70" />
      <div className="space-y-3 p-4">
        <div className="h-3 w-3/4 animate-pulse rounded bg-slate-200/70" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200/70" />
        <div className="h-6 w-2/5 animate-pulse rounded bg-slate-200/70" />
      </div>
    </div>
  );
}
