'use client';

import { Link } from '@/i18n/i18n.navigation';
import {
  formatStars,
  addOnText,
  formatTourPrice,
  needsReconfirmation,
  reconfirmTone,
  soldOutTone,
  type FormattedPrice,
} from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconAlertCircle,
  IconArrowUpRight,
  IconBrandInstagram,
  IconBuildingSkyscraper,
  IconCalendarEvent,
  IconCheck,
  IconChevronLeft,
  IconMapPin,
  IconMoon,
  IconPhone,
  IconPlaneTilt,
  IconTicket,
  IconWorld,
} from '@tabler/icons-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useClarityTracking } from '@/components/clarity/clarity.hook.use-tracking';
import { TourImage } from './tours.component.image';
import { OtherToursLink } from './tours.component.other-tours';
import { TourRequestButton } from './tours.component.request-form';
import {
  leadDepartures,
  PublicTour,
  PublicTourDeparture,
  PublicTourVariant,
  tourDestinationLabel,
  tourDestinationToneKey,
} from './tours.types';

/** Public pill actions; one filled `primary` per decision area. */
const ACTION =
  'flex min-h-12 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
const ACTION_PRIMARY = 'bg-primary text-primary-ink hover:bg-primary-600';
const ACTION_SECONDARY = 'bg-slate-100 text-slate-800 hover:bg-slate-200';

/**
 * Tour detail — the decision page.
 *
 * Three jobs, in order: show every fact the agency actually stated (and mark
 * the ones it didn't), make the hotel options comparable, and get the traveler
 * to the agency. The contact panel is sticky on desktop and pinned to the
 * bottom on mobile, because reaching the agency is the page's only conversion.
 *
 * The agency's free text is rendered as published: the page only ever renders
 * a tour written in its own language, because the listing filters by content
 * language and a mismatched link is a 404 before
 * this component sees it (docs/engine/localization.md §"Crawled content").
 *
 * On a partner storefront (`storefrontHref` set) the page is the same facts
 * with a different hand-off: no agency phone, website, Instagram or request
 * form, and one action that continues to the tour on Monno, which handles
 * booking and support (docs/engine/partner-sales.md §Storefront hosting and
 * pages). Copy that tells the traveler to contact the agency changes with it.
 */
export function TourDetail({
  tour,
  storefrontHref,
}: {
  tour: PublicTour;
  /** Absolute Monno tour URL; turns on storefront mode. */
  storefrontHref?: string;
}) {
  const t = useTranslations('tours.detail');
  const copy = useDetailCopy(storefrontHref, tour.bookable && !tour.soldOut);
  const format = useFormatter();
  const locale = useLocale();
  const destination = tourDestinationLabel(tour, locale);
  const currencyName = useCurrencyFormatter();
  const price = formatTourPrice(tour, {
    amount: (value) => format.number(value, 'integer'),
    currency: currencyName,
  });
  const isFilled = tour.soldOut;
  // Detail view carries the year — a traveler comparing departures needs it.
  const lead = leadDepartures(tour)[0] ?? tour;
  const departure = formatLocalizedDate(
    lead.departureDate,
    lead.departureDateRaw,
    format,
  );
  const returning = formatLocalizedDate(
    lead.returnDate,
    lead.returnDateRaw,
    format,
  );
  const basis =
    tour.priceBasis === 'per_person'
      ? t('priceBasis.perPerson')
      : tour.priceBasis === 'per_room'
      ? t('priceBasis.perRoom')
      : tour.priceBasis === 'total'
      ? t('priceBasis.total')
      : undefined;
  // Old or undated crawled facts stay visible, marked for reconfirmation.
  const reconfirm = needsReconfirmation(tour.freshness);
  return (
    <div className="container mx-auto max-w-6xl px-4 pb-32 pt-5 sm:px-6 md:px-8 lg:pb-20 lg:pt-7">
      <Breadcrumb destination={destination} rootLabel={copy.browseTours} />

      {/* Title before photo (Airbnb): the page says what it is even when the
          agency supplied no picture. */}
      <header className="mb-5 lg:mb-6">
        <h1 className="text-2xl font-black leading-snug tracking-[-0.025em] text-brand-ink sm:text-[2rem]">
          {destination
            ? t('tourWithDestination', { destination })
            : (tour.title ?? t('tour'))}
        </h1>
        {tour.title && destination && (
          <p className="mt-1 text-sm leading-6 text-slate-600 sm:text-[15px]">
            <bdi>{tour.title}</bdi>
          </p>
        )}
        {(isFilled || reconfirm) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className={cn(
                'inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1',
                isFilled ? soldOutTone : reconfirmTone,
              )}
            >
              {isFilled ? t('soldOut') : copy.reconfirmShort}
            </span>
            {/* Beside the status only while the contact panel, which carries
                the same way out, is below the whole page. */}
            {isFilled && !storefrontHref && (
              <OtherToursLink
                tour={tour}
                className="inline-flex min-h-11 items-center rounded-full text-sm font-semibold text-primary-700 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 lg:hidden"
              />
            )}
          </div>
        )}
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
        <main className="min-w-0 space-y-8">
          {/* Beside the price card rather than full-bleed: reaching the agency
              is this page's conversion, so its action stays above the fold. */}
          <Gallery tour={tour} />

          <QuickFacts tour={tour} departure={departure} returning={returning} />

          {/* A single date is already among the facts above. */}
          {tour.departures.length > 1 && (
            <Departures departures={tour.departures} />
          )}

          {tour.variants.length > 0 && (
            <HotelOptions tour={tour} reconfirmLabel={copy.reconfirmShort} />
          )}

          {tour.services && tour.services.length > 0 && (
            <Section title={t('servicesTitle')}>
              <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {tour.services.map((service) => (
                  <li
                    key={service}
                    className="flex items-start gap-2.5 text-sm leading-6 text-slate-700"
                  >
                    <IconCheck
                      size={18}
                      stroke={2.2}
                      aria-hidden
                      className="mt-0.5 shrink-0 text-emerald-700"
                    />
                    <bdi>{service}</bdi>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {/* Neutral on purpose: it is on every tour, and amber is kept for the
              tours that really need reconfirming. */}
          <p className="flex items-start gap-2 border-t border-line pt-6 text-[13px] leading-6 text-slate-600">
            <IconAlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
            <span>{copy.disclaimer}</span>
          </p>
        </main>

        <aside className="lg:sticky lg:top-24 lg:h-fit">
          <ContactPanel
            tour={tour}
            price={price}
            basis={basis}
            isFilled={isFilled}
            storefrontHref={storefrontHref}
          />
        </aside>
      </div>

      <MobileActionBar
        tour={tour}
        price={price}
        isFilled={isFilled}
        storefrontHref={storefrontHref}
      />
    </div>
  );
}

function Breadcrumb({
  destination,
  rootLabel,
}: {
  destination?: string;
  /** `/` is the directory, or the storefront's own home on its host. */
  rootLabel: string;
}) {
  const t = useTranslations('tours.detail');

  return (
    <nav
      aria-label={t('breadcrumbAria')}
      className="mb-3 flex items-center gap-1 text-[13px] text-slate-600"
    >
      <Link
        href="/"
        className="rounded transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {rootLabel}
      </Link>
      {destination && (
        <>
          <IconChevronLeft size={14} className="ltr:rotate-180" aria-hidden />
          <bdi className="font-medium text-brand-ink">{destination}</bdi>
        </>
      )}
    </nav>
  );
}

/** Main image plus thumbnails; falls back to the designed placeholder. */
function Gallery({ tour }: { tour: PublicTour }) {
  const t = useTranslations('tours.detail');
  const locale = useLocale();
  const destination = tourDestinationLabel(tour, locale);
  const images = tour.images ?? [];
  const [active, setActive] = useState(0);
  const isFilled = tour.soldOut;

  return (
    <div className="space-y-2">
      <div
        className={cn(
          'relative overflow-hidden rounded-3xl bg-slate-100',
          // Without a photo the placeholder is a short band, not a large empty
          // picture pushing the facts down.
          images.length > 0 ? 'aspect-[16/10] sm:aspect-[16/9]' : 'h-40 sm:h-52',
        )}
      >
        <TourImage
          src={images[active]}
          destination={destination}
          toneKey={tourDestinationToneKey(tour)}
          alt={t('imageAria', { number: active + 1 })}
          className={cn(isFilled && 'opacity-70 grayscale')}
          iconClassName="size-16"
        />
        {tour.origin && (
          <span className="absolute bottom-3 start-3 flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800">
            <IconPlaneTilt size={15} aria-hidden />
            {t('flightFrom', { origin: tour.origin })}
          </span>
        )}
      </div>

      {images.length > 1 && (
        // Padded so the selected ring is not clipped by the scroller.
        <div className="-mx-1 flex gap-3 overflow-x-auto p-1">
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              onClick={() => setActive(index)}
              aria-label={t('imageAria', { number: index + 1 })}
              aria-pressed={active === index}
              className={cn(
                'size-16 shrink-0 overflow-hidden rounded-2xl bg-slate-100 ring-2 transition-shadow duration-200 focus-visible:outline-none focus-visible:ring-brand-ink sm:size-20',
                active === index
                  ? 'ring-primary'
                  : 'ring-transparent hover:ring-slate-300',
              )}
            >
              <TourImage
                src={image}
                destination={destination}
                toneKey={tourDestinationToneKey(tour)}
                iconClassName="size-5"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function QuickFacts({
  tour,
  departure,
  returning,
}: {
  tour: PublicTour;
  departure?: string;
  returning?: string;
}) {
  const t = useTranslations('tours.detail');
  const locale = useLocale();
  const onlyDeparture =
    tour.departures.length === 1 ? tour.departures[0] : undefined;
  const facts: {
    icon: React.ReactNode;
    label: string;
    value?: string;
    note?: string;
  }[] = [
    {
      icon: <IconMapPin size={17} stroke={1.6} />,
      label: t('destination'),
      value: tourDestinationLabel(tour, locale),
    },
    {
      icon: <IconCalendarEvent size={17} stroke={1.6} />,
      label: t('departureDate'),
      value: departure,
      // With several dates, each row below states its own.
      note:
        onlyDeparture?.seatsLeft != null
          ? t('seatsLeft', { count: onlyDeparture.seatsLeft })
          : undefined,
    },
    {
      icon: <IconCalendarEvent size={17} stroke={1.6} />,
      label: t('returnDate'),
      value: returning,
    },
    {
      icon: <IconMoon size={17} stroke={1.6} />,
      label: t('duration'),
      value:
        tour.nights == null ? undefined : t('nights', { count: tour.nights }),
    },
    {
      icon: <IconPlaneTilt size={17} stroke={1.6} />,
      label: t('flightType'),
      value: tour.flightType,
    },
    {
      icon: <IconBuildingSkyscraper size={17} stroke={1.6} />,
      label: t('hotel'),
      // `hotelName` is denormalized only for single-option tours, so on a
      // multi-option tour it is null *by design* — calling that "نامشخص" would
      // contradict the hotel list sitting right below, so the option count
      // stands in for it.
      value:
        tour.hotelName ??
        (tour.variants.length > 1
          ? t('optionCount', { count: tour.variants.length })
          : tour.variants[0]?.hotelName),
    },
  ];

  return (
    <Section title={t('factsTitle')}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-3xl bg-surface-soft p-5 sm:grid-cols-3 sm:p-6">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs text-slate-600">
              <span aria-hidden>{fact.icon}</span>
              {fact.label}
            </dt>
            {/* An absent fact is labelled, not hidden and not invented. */}
            <dd
              className={cn(
                'mt-1 break-words text-sm',
                fact.value
                  ? 'font-bold text-brand-ink'
                  : 'font-medium text-slate-600',
              )}
            >
              <bdi>{fact.value ?? t('unknown')}</bdi>
              {fact.note && (
                <span className="mt-0.5 block text-xs font-medium text-slate-600">
                  {fact.note}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/** Every upcoming date, soonest first; a full one stays listed and says so. */
function Departures({ departures }: { departures: PublicTourDeparture[] }) {
  const t = useTranslations('tours.detail');
  const format = useFormatter();

  return (
    <Section
      title={t('departuresTitle')}
      hint={t('departureCount', { count: departures.length })}
    >
      <ul className="divide-y divide-line rounded-3xl border border-line bg-white px-5">
        {departures.map((departure) => {
          const from = formatLocalizedDate(
            departure.departureDate,
            departure.departureDateRaw,
            format,
          );
          const to = formatLocalizedDate(
            departure.returnDate,
            departure.returnDateRaw,
            format,
          );
          const isFilled = departure.soldOut;
          return (
            <li
              key={departure.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4"
            >
              <span
                className={cn(
                  'text-sm font-bold',
                  isFilled ? 'text-slate-500' : 'text-brand-ink',
                )}
              >
                {from && to ? t('departureSpan', { from, to }) : from ?? t('unknown')}
                {departure.seatsLeft != null && (
                  <span className="mt-0.5 block text-xs font-medium text-slate-600">
                    {t('seatsLeft', { count: departure.seatsLeft })}
                  </span>
                )}
              </span>
              {(isFilled || departure.priceAmount != null) && (
                <div className="ms-auto flex items-center gap-3">
                  {isFilled && (
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs ring-1',
                        soldOutTone,
                      )}
                    >
                      {t('soldOut')}
                    </span>
                  )}
                  {departure.priceAmount != null && (
                    <RowPrice
                      amount={departure.priceAmount}
                      currency={departure.priceCurrency}
                      addOnAmount={departure.priceAddOnAmount}
                      addOnCurrency={departure.priceAddOnCurrency}
                      muted={isFilled}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** A row's own price, with both parts of a mixed-currency one. */
function RowPrice({
  amount,
  currency,
  addOnAmount,
  addOnCurrency,
  muted,
}: {
  amount: number;
  currency?: string;
  addOnAmount?: number;
  addOnCurrency?: string;
  muted: boolean;
}) {
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();

  return (
    <div className="text-end">
      <span
        className={cn(
          'text-base font-extrabold',
          muted ? 'text-slate-500' : 'text-brand-ink',
        )}
      >
        {format.number(amount, 'integer')}
      </span>
      <span className="ms-1 text-xs text-slate-600">
        {currencyName(currency)}
      </span>
      {addOnAmount != null && addOnCurrency && (
        <span className="block text-xs font-semibold text-slate-700">
          {addOnText({
            amount: format.number(addOnAmount, 'integer'),
            currency: currencyName(addOnCurrency),
          })}
        </span>
      )}
    </div>
  );
}

/**
 * The hotel options behind the price range — the thing a traveler actually
 * compares, and the reason the tour shows "از X تا Y" rather than one number.
 */
function HotelOptions({
  tour,
  reconfirmLabel,
}: {
  tour: PublicTour;
  reconfirmLabel: string;
}) {
  const t = useTranslations('tours.detail');

  return (
    <Section
      title={t('hotelOptionsTitle')}
      hint={t('optionCount', { count: tour.variants.length })}
    >
      <ul className="divide-y divide-line rounded-3xl border border-line bg-white px-5">
        {tour.variants.map((variant) => (
          <VariantRow
            key={variant.id}
            variant={variant}
            reconfirm={needsReconfirmation(tour.freshness)}
            reconfirmLabel={reconfirmLabel}
          />
        ))}
      </ul>
    </Section>
  );
}

function VariantRow({
  variant,
  reconfirm,
  reconfirmLabel,
}: {
  variant: PublicTourVariant;
  /** The tour's facts are overdue or undated. */
  reconfirm: boolean;
  reconfirmLabel: string;
}) {
  const t = useTranslations('tours.detail');
  const stars = formatStars(variant.hotelStars);
  const isFilled = variant.soldOut;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
      {/* On a phone the name takes its own line rather than being cut short. */}
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <div className="flex flex-wrap items-center gap-x-2">
          <bdi
            className={cn(
              'break-words text-sm font-bold',
              isFilled ? 'text-slate-500' : 'text-brand-ink',
            )}
          >
            {variant.hotelName ?? t('unknownHotel')}
          </bdi>
          {stars && <span className="text-[12px] text-amber-500">{stars}</span>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
          {variant.roomBasis && <bdi>{variant.roomBasis}</bdi>}
          {variant.roomBasis && variant.flightType && (
            <span aria-hidden>·</span>
          )}
          {variant.flightType && <bdi>{variant.flightType}</bdi>}
        </div>
      </div>

      <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
        {(isFilled || reconfirm) && (
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-xs ring-1',
              isFilled ? soldOutTone : reconfirmTone,
            )}
          >
            {isFilled ? t('soldOut') : reconfirmLabel}
          </span>
        )}
        {variant.priceAmount != null ? (
          <RowPrice
            amount={variant.priceAmount}
            currency={variant.priceCurrency}
            addOnAmount={variant.priceAddOnAmount}
            addOnCurrency={variant.priceAddOnCurrency}
            muted={isFilled}
          />
        ) : (
          <span className="text-end text-[13px] text-slate-600">
            {t('unknownPrice')}
          </span>
        )}
      </div>
    </li>
  );
}

/**
 * How current the facts beside it are. Crawled facts carry their own last
 * observation; when that is overdue or undated the traveler is told to
 * confirm with the agency. Agency-entered facts carry their edit time instead.
 */
function FreshnessNote({
  tour,
  reconfirmTitle,
}: {
  tour: PublicTour;
  reconfirmTitle: string;
}) {
  const t = useTranslations('tours.detail');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const { freshness } = tour;
  const relative = (iso: string) =>
    formatLocalizedRelativeTime(iso, format, now) ??
    format.dateTime(new Date(iso), { dateStyle: 'medium' });

  if (freshness.basis === 'agency') {
    return (
      <p className="text-xs leading-5 text-slate-600">
        {t('agencyEntered', { relative: relative(freshness.updatedAt) })}
      </p>
    );
  }

  const seen = relative(freshness.lastObservedAt);
  // With nothing left to book there is nothing to confirm before booking.
  if (tour.soldOut || !needsReconfirmation(freshness)) {
    return (
      <p className="text-xs leading-5 text-slate-600">
        {t('lastSeen', { relative: seen })}
      </p>
    );
  }

  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-2xl bg-amber-50 p-3.5 text-amber-900 ring-1 ring-amber-200"
    >
      <IconAlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
      <div className="space-y-1 text-[13px] leading-6">
        <p className="font-semibold">{reconfirmTitle}</p>
        <p>{t('reconfirmBody', { relative: seen })}</p>
      </div>
    </div>
  );
}

/** Price, availability, and the way to reach the agency. */
function ContactPanel({
  tour,
  price,
  basis,
  isFilled,
  storefrontHref,
}: {
  tour: PublicTour;
  price: FormattedPrice;
  basis?: string;
  isFilled: boolean;
  storefrontHref?: string;
}) {
  const t = useTranslations('tours.detail');
  const copy = useDetailCopy(storefrontHref);
  const { trackCustomEvent } = useClarityTracking();
  const { phone, instagram, name } = tour.agency;
  const bookable = tour.bookable && !isFilled;

  return (
    <div className="space-y-4 rounded-3xl border border-line bg-white p-5 shadow-lift sm:p-6">
      <div>
        {price.known ? (
          <>
            <span className="text-[13px] text-slate-600">
              {price.upperAmount ? t('priceFrom') : t('price')}
            </span>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
              <span
                className={cn(
                  'text-[1.75rem] font-black leading-tight tracking-tight',
                  isFilled ? 'text-slate-500' : 'text-brand-ink',
                )}
              >
                {price.amount}
              </span>
              <span className="text-sm text-slate-600">
                {price.currency}
              </span>
              {/* A mixed-currency price is paid as both parts together. */}
              {price.addOn && (
                <span
                  className={cn(
                    'text-base font-bold',
                    isFilled ? 'text-slate-500' : 'text-brand-ink',
                  )}
                >
                  {addOnText(price.addOn)}
                </span>
              )}
            </div>
            {price.upperAmount && (
              <span className="mt-1 block text-[13px] text-slate-600">
                {t('priceRange', {
                  upper: price.upperAmount!,
                  // The add-on belongs to the amount, before "depending on the hotel".
                  currency: price.upperAddOn
                    ? `${price.currency} ${addOnText(price.upperAddOn)}`
                    : price.currency,
                })}
              </span>
            )}
            {basis && (
              <span className="mt-1 block text-[13px] text-slate-600">
                {basis}
              </span>
            )}
          </>
        ) : (
          <>
            <span className="text-lg font-bold text-brand-ink">
              {t('priceNotAnnounced')}
            </span>
            <span className="mt-1 block text-[13px] leading-6 text-slate-600">
              {copy.priceNotAnnouncedDescription}
            </span>
          </>
        )}
      </div>

      <FreshnessNote tour={tour} reconfirmTitle={copy.reconfirmTitle} />

      {isFilled && (
        <p className="rounded-2xl bg-red-50 px-3.5 py-3 text-[13px] leading-6 text-red-700 ring-1 ring-red-100">
          {copy.filledDescription}
        </p>
      )}

      <div className="border-t border-line pt-4">
        <span className="text-xs text-slate-600">{t('organizer')}</span>
        <p className="mt-0.5 text-[15px] font-bold text-brand-ink">
          <bdi>{name}</bdi>
        </p>
      </div>

      {storefrontHref ? (
        isFilled ? (
          <StorefrontToursAction />
        ) : (
          <MonnoAction href={storefrontHref} />
        )
      ) : (
      <div className="space-y-2">
        {/* Booking leads when the tour can be bought here; the request form
            and the agency's own contacts stay beside it, unchanged. */}
        {bookable && <BookAction tourId={tour.id} />}
        {/* Nothing is left to book, so asking the agency leads, then the
            other tours to the same place. */}
        {isFilled && (
          <>
            <TourRequestButton
              tour={tour}
              variant="primary"
              className={cn(ACTION, ACTION_PRIMARY, 'w-full')}
            />
            <OtherToursLink
              tour={tour}
              className={cn(ACTION, ACTION_SECONDARY, 'w-full')}
            />
          </>
        )}
        {phone ? (
          <a
            href={`tel:${phone}`}
            onClick={() => trackCustomEvent('tour_contact_phone_click')}
            className={cn(
              ACTION,
              'w-full',
              bookable || isFilled ? ACTION_SECONDARY : ACTION_PRIMARY,
            )}
          >
            <IconPhone size={17} />
            <span dir="ltr">{phone}</span>
          </a>
        ) : (
          // A statement, not a control: it must not look pressable.
          <p className="py-1 text-center text-[13px] text-slate-600">
            {t('missingPhone')}
          </p>
        )}

        {/* A request is an addition beside the direct contacts, never a gate
            in front of them. */}
        {!isFilled && (
          <TourRequestButton
            tour={tour}
            variant={phone || bookable ? 'secondary' : 'primary'}
            className={cn(
              ACTION,
              'w-full lg:px-4',
              phone || bookable ? ACTION_SECONDARY : ACTION_PRIMARY,
            )}
          />
        )}

        {tour.sourceUrl && (
          <a
            href={tour.sourceUrl}
            target="_blank"
            rel="noreferrer noopener"
            onClick={() => trackCustomEvent('tour_contact_site_click')}
            className={cn(ACTION, ACTION_SECONDARY, 'w-full')}
          >
            <IconWorld size={18} aria-hidden />
            {t('tourWebsite')}
          </a>
        )}

        {instagram && (
          <a
            href={`https://instagram.com/${instagram.replace(/^@/, '')}`}
            target="_blank"
            rel="noreferrer noopener"
            className={cn(ACTION, ACTION_SECONDARY, 'w-full')}
          >
            <IconBrandInstagram size={18} aria-hidden />
            {t('instagramMessage')}
          </a>
        )}
      </div>
      )}
    </div>
  );
}

/**
 * "Book on Monno" — to the signed-in booking form, which sends a signed-out
 * visitor through OTP login and back (E10-7).
 */
function BookAction({
  tourId,
  compact,
}: {
  tourId: number;
  compact?: boolean;
}) {
  const t = useTranslations('tours.detail.book');
  const { trackCustomEvent } = useClarityTracking();

  return (
    <Link
      href={`/tours/${tourId}/book`}
      onClick={() => trackCustomEvent('tour_book_click')}
      className={cn(
        ACTION,
        ACTION_PRIMARY,
        compact ? 'shrink-0' : 'w-full',
      )}
    >
      <IconTicket
        size={18}
        aria-hidden
        // The narrow mobile bar needs the room for the price.
        className={cn(compact && 'hidden sm:block')}
      />
      {t('action')}
    </Link>
  );
}

/**
 * The storefront's single hand-off: an absolute link that lands on the tour's
 * checkout on Monno (through the attribution claim). Absolute on purpose — relative to a storefront host it would resolve to the
 * storefront's own copy of the page.
 */
function MonnoAction({
  href,
  compact,
}: {
  href: string;
  compact?: boolean;
}) {
  const t = useTranslations('tours.detail.storefront');

  const action = (
    <a
      href={href}
      className={cn(
        ACTION,
        ACTION_PRIMARY,
        compact ? 'shrink-0' : 'w-full',
      )}
    >
      {t('action')}
      <IconArrowUpRight size={17} className="rtl:-scale-x-100" aria-hidden />
    </a>
  );
  if (compact) return action;

  // The action leaves the storefront for monno's checkout; saying so before
  // the click keeps the change of site from reading as a wrong turn.
  return (
    <div className="space-y-2">
      {action}
      <p className="text-center text-xs text-slate-600">{t('actionHint')}</p>
    </div>
  );
}

/**
 * A full tour on a storefront has nothing to hand off to Monno, so its one
 * action stays here: the storefront's other tours (`/` on its own host).
 */
function StorefrontToursAction({ compact }: { compact?: boolean }) {
  const t = useTranslations('tours.detail.storefront');

  return (
    <Link
      href="/"
      className={cn(ACTION, ACTION_PRIMARY, compact ? 'shrink-0' : 'w-full')}
    >
      {t('otherTours')}
    </Link>
  );
}

/**
 * The strings that tell a traveler where to go next. On the main site that is
 * the agency; on a storefront it is Monno, so the page never sends the
 * reader to a contact it does not show.
 */
function useDetailCopy(storefrontHref?: string, bookable?: boolean) {
  const t = useTranslations('tours.detail');
  const s = useTranslations('tours.detail.storefront');
  const storefront = !!storefrontHref;

  return {
    browseTours: storefront ? s('browseTours') : t('browseTours'),
    disclaimer: storefront
      ? s('disclaimer')
      : bookable
        ? t('disclaimerBookable')
        : t('disclaimer'),
    reconfirmShort: storefront ? s('reconfirmShort') : t('reconfirmShort'),
    reconfirmTitle: storefront ? s('reconfirmTitle') : t('reconfirmTitle'),
    filledDescription: storefront
      ? s('filledDescription')
      : t('filledDescription'),
    priceNotAnnouncedDescription: storefront
      ? s('priceNotAnnouncedDescription')
      : t('priceNotAnnouncedDescription'),
  };
}

/** Mobile conversion path: price and the call button always within thumb reach. */
function MobileActionBar({
  tour,
  price,
  isFilled,
  storefrontHref,
}: {
  tour: PublicTour;
  price: FormattedPrice;
  isFilled: boolean;
  storefrontHref?: string;
}) {
  const t = useTranslations('tours.detail');
  const copy = useDetailCopy(storefrontHref);
  const { trackCustomEvent } = useClarityTracking();
  const { phone } = tour.agency;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 backdrop-blur-xl lg:hidden">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {price.known ? (
            <>
              {price.upperAmount && (
                <span className="block text-xs text-slate-600">
                  {t('startsFrom')}
                </span>
              )}
              <span
                className={cn(
                  'flex flex-wrap items-baseline gap-x-1',
                  isFilled ? 'text-slate-500' : 'text-brand-ink',
                )}
              >
                <span className="text-[15px] font-black sm:text-[17px]">
                  {price.amount}
                </span>
                <span className="text-xs text-slate-600">
                  {price.currency}
                </span>
                {price.addOn && (
                  <span className="text-xs font-bold">
                    {addOnText(price.addOn)}
                  </span>
                )}
              </span>
            </>
          ) : (
            <span className="text-[13px] font-semibold text-slate-600">
              {t('unknownPrice')}
            </span>
          )}
          {!isFilled && needsReconfirmation(tour.freshness) && (
            <span className="block text-xs font-medium text-amber-700">
              {copy.reconfirmShort}
            </span>
          )}
        </div>

        {storefrontHref ? (
          isFilled ? (
            <StorefrontToursAction compact />
          ) : (
            <MonnoAction href={storefrontHref} compact />
          )
        ) : (
        <div className="flex shrink-0 items-center gap-2">
          {!isFilled && (
            <TourRequestButton
              tour={tour}
              variant={phone || tour.bookable ? 'secondary' : 'primary'}
              compact
              className="size-12 rounded-full !p-0"
            />
          )}
          {tour.bookable || isFilled ? (
            <>
              {phone && (
                <a
                  href={`tel:${phone}`}
                  aria-label={t('contactAgency')}
                  onClick={() => trackCustomEvent('tour_contact_phone_click')}
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-800 transition-colors duration-200 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <IconPhone size={17} aria-hidden />
                </a>
              )}
              {isFilled ? (
                <TourRequestButton
                  tour={tour}
                  variant="primary"
                  className={cn(ACTION, ACTION_PRIMARY, 'shrink-0')}
                />
              ) : (
                <BookAction tourId={tour.id} compact />
              )}
            </>
          ) : phone && (
            <a
              href={`tel:${phone}`}
              onClick={() => trackCustomEvent('tour_contact_phone_click')}
              className={cn(ACTION, ACTION_PRIMARY, 'shrink-0')}
            >
              <IconPhone size={16} />
              {t('contactAgency')}
            </a>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-brand-ink">
          {title}
        </h2>
        {hint && <span className="text-[13px] text-slate-600">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function formatLocalizedDate(
  iso: string | undefined,
  raw: string | undefined,
  format: ReturnType<typeof useFormatter>,
): string | undefined {
  if (!iso) return raw || undefined;
  return format.dateTime(new Date(iso), 'full');
}

function formatLocalizedRelativeTime(
  iso: string | undefined,
  format: ReturnType<typeof useFormatter>,
  now: Date,
): string | undefined {
  if (!iso) return undefined;

  const confirmedAt = new Date(iso);
  if (confirmedAt.getTime() > now.getTime()) return undefined;
  return format.relativeTime(confirmedAt, now);
}
