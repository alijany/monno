'use client';

import {
  capacityTones,
  formatStars,
  addOnText,
  formatTourPrice,
  needsReconfirmation,
  presentableCapacity,
  reconfirmTone,
} from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import {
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
 * The shape follows Airbnb's listing grid — photo first, facts underneath —
 * set on a light tile so cards stay distinct in a dense grid on a white page.
 * The whole card is the link.
 *
 * Sold-out tours are not hidden (founder decision, 2026-08-04) — they are
 * drained of colour and drop to the end of the grid, so the listing still
 * proves the data is live without wasting the traveler's attention.
 *
 * Every card here is written in the visitor's language: the listing itself is
 * filtered by content language, so the agency's own wording can be rendered
 * plainly, with no badge and nothing suppressed (docs/engine/localization.md
 * §"Crawled content").
 */
export function TourCard({
  tour,
  storefront,
}: {
  tour: PublicTour;
  /** On a partner storefront the page behind the card has no agency contact. */
  storefront?: boolean;
}) {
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
  // Old or undated crawled facts stay listed, but nothing on the card reads
  // as current availability.
  const reconfirm = needsReconfirmation(tour.freshness);
  const capacity = presentableCapacity(tour.capacityStatus, tour.freshness);
  const lastSeen =
    tour.freshness.basis === 'source'
      ? formatConfirmedAt(tour.freshness.lastObservedAt, format, now)
      : undefined;
  const optionCount = tour.variants.length;
  // The date line is the next departure; the rest are counted beside it.
  const moreDates = tour.departures.length - 1;
  const { hotelName } = tour;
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
      className="group block h-full rounded-3xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4"
    >
      {/* A light tile, not a frame: on a white page it is what separates one
          tour from the next in a dense grid. It turns white and lifts on hover. */}
      <article className="flex h-full flex-col rounded-3xl bg-surface-soft p-2 transition-[background-color,box-shadow] duration-200 group-hover:bg-white group-hover:shadow-lift">
        {/* ── Media: the photo sells the place; badges sit on it as pills ── */}
        <div className="relative aspect-[20/17] overflow-hidden rounded-[1.25rem] bg-slate-200">
          <TourImage
            src={tour.images?.[0]}
            destination={destination}
            toneKey={tourDestinationToneKey(tour)}
            alt={t('imageAlt', { destination: destination ?? t('tour') })}
            className={cn(
              'transition-transform duration-500 ease-out group-hover:scale-[1.04]',
              isFilled && 'opacity-60 grayscale',
            )}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-slate-950/25 to-transparent" />

          <div className="absolute top-3 start-3 end-3 flex flex-wrap items-start gap-1.5">
            {/* Whether this departure can be bought on monno or still needs
                the agency — never a ranking signal. Every storefront tour can
                be, so there it would say nothing. */}
            {tour.bookable && !isFilled && !storefront && (
              <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-ink shadow-sm">
                {t('bookable')}
              </span>
            )}
            <span
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ring-1 backdrop-blur',
                capacity ? capacityTones[capacity] : reconfirmTone,
              )}
            >
              {capacity ? t(`capacity.${capacity}`) : t('reconfirm')}
            </span>
          </div>

          {nights && (
            <span className="absolute bottom-3 end-3 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-sm">
              <IconMoon size={13} stroke={2} />
              {nights}
            </span>
          )}
        </div>

        {/* ── Body: where, then the facts that decide a click ── */}
        <div className="flex flex-1 flex-col px-2 pb-2 pt-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="truncate text-[15px] font-bold text-brand-ink">
              {destination ?? tour.title ?? t('tour')}
            </h3>
            {tour.origin && (
              <span className="shrink-0 text-[12px] text-slate-600">
                {t('flightFrom', { origin: tour.origin })}
              </span>
            )}
          </div>

          {tour.title && destination && (
            <p className="mt-0.5 line-clamp-1 text-[13px] text-slate-600">
              {tour.title}
            </p>
          )}

          <dl className="mb-3 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-700">
            <div className="flex items-center gap-1">
              <IconCalendarEvent
                size={14}
                stroke={1.8}
                className="shrink-0 text-slate-400"
              />
              <dd>
                {dates ? (
                  // Isolated: unparsed source text must not reorder the count
                  // beside it.
                  <bdi>{dates}</bdi>
                ) : (
                  // Explicit unknown — a date is never inferred.
                  <span className="text-slate-500">{t('unknownDate')}</span>
                )}
                {moreDates > 0 && (
                  <span className="ms-1.5 whitespace-nowrap font-semibold text-slate-600">
                    {t('moreDates', { count: moreDates })}
                  </span>
                )}
              </dd>
            </div>

            {(hotelName || optionCount > 0) && (
              <div className="flex min-w-0 items-center gap-1">
                <IconBuildingSkyscraper
                  size={14}
                  stroke={1.8}
                  className="shrink-0 text-slate-400"
                />
                <dd className="truncate">
                  {hotelName ? (
                    <>
                      {hotelName}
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
          {/* Wraps rather than squeezes: a long price (a mixed-currency one
              above all) takes the row and the agency moves under it, instead
              of the price breaking one word per line. */}
          <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2 border-t border-line pt-3">
            <div className="min-w-0">
              {price.known ? (
                <p
                  className={cn(
                    'flex flex-wrap items-baseline gap-x-1',
                    isFilled ? 'text-slate-400' : 'text-brand-ink',
                  )}
                >
                  {price.upperAmount && (
                    <span className="whitespace-nowrap text-[12px] text-slate-600">
                      {t('startsFrom')}
                    </span>
                  )}
                  <span className="whitespace-nowrap">
                    <span className="text-[16px] font-extrabold tracking-tight">
                      {price.amount}
                    </span>{' '}
                    <span className="text-[12px] font-medium text-slate-600">
                      {price.currency}
                    </span>
                  </span>
                  {/* A mixed-currency price is paid as both parts together. */}
                  {price.addOn && (
                    <span className="whitespace-nowrap text-[12px] font-bold">
                      {addOnText(price.addOn)}
                    </span>
                  )}
                  {priceBasis && (
                    <span className="text-[12px] font-medium text-slate-600">
                      · {priceBasis}
                    </span>
                  )}
                </p>
              ) : (
                // A missing price is stated, never filled in with a number.
                <p className="text-[13px] font-semibold text-slate-600">
                  {t('unknownPrice')}
                  <span className="block text-[11px] font-normal text-slate-500">
                    {t('contactForPrice')}
                  </span>
                </p>
              )}
            </div>

            <div className="min-w-0 shrink-0 text-end">
              <span className="block max-w-[9rem] truncate text-[11px] font-semibold text-slate-700">
                {tour.agency.name}
              </span>
              {reconfirm ? (
                lastSeen && (
                  <span className="block text-[11px] text-slate-500">
                    {t('lastSeen', { relative: lastSeen })}
                  </span>
                )
              ) : (
                confirmedAt && (
                  <span className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-emerald-700">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    {t('confirmed', { relative: confirmedAt })}
                  </span>
                )
              )}
            </div>
          </div>

          {/* The whole card is the link; say where it leads for assistive tech. */}
          <span className="sr-only">
            {isFilled || storefront ? t('viewDetails') : t('viewAndContact')}
          </span>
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
    <div className="rounded-3xl bg-surface-soft p-2">
      <div className="aspect-[20/17] animate-pulse rounded-[1.25rem] bg-slate-200/80" />
      <div className="space-y-2.5 px-2 pb-2 pt-3">
        <div className="h-3.5 w-1/2 animate-pulse rounded-full bg-slate-200/80" />
        <div className="h-3 w-3/4 animate-pulse rounded-full bg-slate-200/80" />
        <div className="h-4 w-2/5 animate-pulse rounded-full bg-slate-200/80" />
      </div>
    </div>
  );
}
