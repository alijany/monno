'use client';

import { Link } from '@/i18n/i18n.navigation';
import {
  capacityTones,
  formatStars,
  formatTourPrice,
  needsReconfirmation,
  presentableCapacity,
  reconfirmTone,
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
import { TourRequestButton } from './tours.component.request-form';
import {
  PublicTour,
  PublicTourVariant,
  tourDestinationLabel,
  tourDestinationToneKey,
} from './tours.types';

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
 * language and a mismatched link is redirected to the tour's locale before
 * this component sees it (docs/engine/localization.md §"Crawled content").
 *
 * On a partner storefront (`storefrontHref` set) the page is the same facts
 * with a different hand-off: no agency phone, website, Instagram or request
 * form, and one action that continues to the tour on Veravoy, which handles
 * booking and support (docs/engine/partner-sales.md §Storefront hosting and
 * pages). Copy that tells the traveler to contact the agency changes with it.
 */
export function TourDetail({
  tour,
  storefrontHref,
}: {
  tour: PublicTour;
  /** Absolute Veravoy tour URL; turns on storefront mode. */
  storefrontHref?: string;
}) {
  const t = useTranslations('tours.detail');
  const copy = useDetailCopy(storefrontHref);
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const locale = useLocale();
  const destination = tourDestinationLabel(tour, locale);
  const currencyName = useCurrencyFormatter();
  const price = formatTourPrice(tour, {
    amount: (value) => format.number(value, 'integer'),
    currency: currencyName,
  });
  const isFilled = tour.capacityStatus === 'filled';
  // Detail view carries the year — a traveler comparing departures needs it.
  const departure = formatLocalizedDate(
    tour.departureDate,
    tour.departureDateRaw,
    format,
  );
  const returning = formatLocalizedDate(
    tour.returnDate,
    tour.returnDateRaw,
    format,
  );
  const confirmedAt = formatLocalizedRelativeTime(
    tour.capacityConfirmedAt,
    format,
    now,
  );
  const basis =
    tour.priceBasis === 'per_person'
      ? t('priceBasis.perPerson')
      : tour.priceBasis === 'per_room'
      ? t('priceBasis.perRoom')
      : tour.priceBasis === 'total'
      ? t('priceBasis.total')
      : undefined;
  // Old or undated crawled facts stay visible, but "available" is not
  // presented as current; the recorded value is kept in the notice below.
  const reconfirm = needsReconfirmation(tour.freshness);
  const capacity = presentableCapacity(tour.capacityStatus, tour.freshness);
  const capacityLabel = capacity
    ? {
        available: t('capacity.available'),
        filled: t('capacity.filled'),
        unknown: t('capacity.unknown'),
      }[capacity]
    : copy.reconfirmShort;

  return (
    <div className="container mx-auto max-w-6xl px-4 pb-32 pt-6 sm:px-6 md:px-8 lg:pb-16 lg:pt-8">
      <Breadcrumb destination={destination} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <main className="min-w-0 space-y-6">
          <Gallery tour={tour} />

          <section>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-[11px] font-medium ring-1',
                  capacity ? capacityTones[capacity] : reconfirmTone,
                )}
              >
                {capacityLabel}
              </span>
              {confirmedAt &&
                (reconfirm ? (
                  // A recorded declaration, not a current one: no live dot.
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] text-slate-600 ring-1 ring-slate-500/15">
                    {t('confirmed', { relative: confirmedAt })}
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] text-emerald-700 ring-1 ring-emerald-600/15">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    {t('confirmed', { relative: confirmedAt })}
                  </span>
                ))}
            </div>

            <h1
              dir="auto"
              className="mt-3 text-xl font-black leading-snug tracking-[-0.025em] text-brand-ink sm:text-[2rem]"
            >
              {destination
                ? t('tourWithDestination', { destination })
                : tour.title ?? t('tour')}
            </h1>
            {tour.title && destination && (
              <p
                dir="auto"
                className="mt-2 text-[13px] leading-relaxed text-slate-600 sm:text-[15px]"
              >
                {tour.title}
              </p>
            )}
          </section>

          <QuickFacts tour={tour} departure={departure} returning={returning} />

          {tour.variants.length > 0 && (
            <HotelOptions tour={tour} reconfirmLabel={copy.reconfirmShort} />
          )}

          {tour.services && tour.services.length > 0 && (
            <Section title={t('servicesTitle')}>
              <ul className="flex flex-wrap gap-2">
                {tour.services.map((service) => (
                  <li
                    key={service}
                    className="flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-[12px] text-slate-700"
                  >
                    <IconCheck size={14} className="text-emerald-500" />
                    <span dir="auto">{service}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-[11px] leading-relaxed text-amber-800">
            <IconAlertCircle size={16} className="mt-0.5 shrink-0" />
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

function Breadcrumb({ destination }: { destination?: string }) {
  const t = useTranslations('tours.detail');

  return (
    <nav
      aria-label={t('breadcrumbAria')}
      className="mb-4 flex items-center gap-1 text-[11px] text-slate-400"
    >
      <Link href="/" className="transition-colors hover:text-primary-700">
        {t('browseTours')}
      </Link>
      {destination && (
        <>
          <IconChevronLeft size={13} className="ltr:rotate-180" />
          <span dir="auto" className="text-slate-600">
            {destination}
          </span>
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
  const isFilled = tour.capacityStatus === 'filled';

  return (
    <div className="space-y-2">
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-line bg-slate-100 sm:aspect-[16/9]">
        <TourImage
          src={images[active]}
          destination={destination}
          toneKey={tourDestinationToneKey(tour)}
          alt={t('imageAria', { number: active + 1 })}
          className={cn(isFilled && 'opacity-70 grayscale')}
          iconClassName="size-16"
        />
        {tour.origin && (
          <span className="absolute bottom-3 start-3 flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/55 px-3 py-1.5 text-[11px] text-white backdrop-blur-sm">
            <IconPlaneTilt size={14} />
            {t('flightFrom', { origin: tour.origin })}
          </span>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              onClick={() => setActive(index)}
              aria-label={t('imageAria', { number: index + 1 })}
              className={cn(
                'size-16 shrink-0 overflow-hidden rounded-lg ring-2 transition-colors',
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
  const facts = [
    {
      icon: <IconMapPin size={17} stroke={1.6} />,
      label: t('destination'),
      value: tourDestinationLabel(tour, locale),
    },
    {
      icon: <IconCalendarEvent size={17} stroke={1.6} />,
      label: t('departureDate'),
      value: departure,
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
      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="rounded-xl border border-line bg-white p-3"
          >
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="text-primary-700">{fact.icon}</span>
              {fact.label}
            </dt>
            {/* An absent fact is labelled, not hidden and not invented. */}
            <dd
              dir="auto"
              className={cn(
                'mt-1 text-[13px] font-medium',
                fact.value ? 'text-slate-800' : 'text-slate-400',
              )}
            >
              {fact.value ?? t('unknown')}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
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
      <ul className="space-y-2">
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
  /** The tour's facts are overdue or undated: no option reads as available. */
  reconfirm: boolean;
  reconfirmLabel: string;
}) {
  const t = useTranslations('tours.detail');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const stars = formatStars(variant.hotelStars);
  const isFilled = variant.capacityStatus === 'filled';
  const capacity =
    reconfirm && variant.capacityStatus === 'available'
      ? undefined
      : variant.capacityStatus;
  const capacityLabel = capacity
    ? {
        available: t('capacity.availableShort'),
        filled: t('capacity.filledShort'),
        unknown: t('capacity.unknownShort'),
      }[capacity]
    : reconfirmLabel;

  return (
    <li
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors duration-200',
        isFilled
          ? 'border-line bg-canvas'
          : 'border-line bg-white hover:border-primary-300',
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            dir="auto"
            className={cn(
              'truncate text-[13px] font-semibold',
              isFilled ? 'text-slate-400' : 'text-slate-800',
            )}
          >
            {variant.hotelName ?? t('unknownHotel')}
          </span>
          {stars && <span className="text-[12px] text-amber-500">{stars}</span>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
          {variant.roomBasis && <span dir="auto">{variant.roomBasis}</span>}
          {variant.flightType && <span dir="auto">· {variant.flightType}</span>}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] ring-1',
            capacity ? capacityTones[capacity] : reconfirmTone,
          )}
        >
          {capacityLabel}
        </span>
        <div className="text-end">
          {variant.priceAmount != null ? (
            <>
              <span
                className={cn(
                  'text-[15px] font-bold',
                  isFilled ? 'text-slate-400' : 'text-slate-900',
                )}
              >
                {format.number(variant.priceAmount, 'integer')}
              </span>
              <span className="ms-1 text-[10px] text-slate-400">
                {currencyName(variant.priceCurrency)}
              </span>
            </>
          ) : (
            <span className="text-[12px] text-slate-400">
              {t('unknownPrice')}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

/** Price, availability, and the way to reach the agency. */
/**
 * How current the facts beside it are. Crawled facts carry their own last
 * observation; when that is overdue or undated the traveler is told to
 * confirm with the agency, and the recorded capacity is kept readable as what
 * it is — a past record. Agency-entered facts carry their edit time instead.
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
      <p className="text-[11px] leading-relaxed text-slate-500">
        {t('agencyEntered', { relative: relative(freshness.updatedAt) })}
      </p>
    );
  }

  const seen = relative(freshness.lastObservedAt);
  if (!needsReconfirmation(freshness)) {
    return (
      <p className="text-[11px] leading-relaxed text-slate-500">
        {t('lastSeen', { relative: seen })}
      </p>
    );
  }

  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-amber-900"
    >
      <IconAlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
      <div className="space-y-1 text-[12px] leading-relaxed">
        <p className="font-semibold">{reconfirmTitle}</p>
        <p>{t('reconfirmBody', { relative: seen })}</p>
        {tour.capacityStatus === 'available' && (
          <p className="text-amber-800/80">
            {t('recordedCapacity', { capacity: t('capacity.available') })}
          </p>
        )}
      </div>
    </div>
  );
}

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

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-white p-5 shadow-lift">
      <div>
        {price.known ? (
          <>
            <span className="text-[11px] text-slate-400">
              {price.upperAmount ? t('priceFrom') : t('price')}
            </span>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span
                className={cn(
                  'text-2xl font-black tracking-tight',
                  isFilled ? 'text-slate-400' : 'text-slate-900',
                )}
              >
                {price.amount}
              </span>
              <span className="text-[12px] text-slate-500">
                {price.currency}
              </span>
            </div>
            {price.upperAmount && (
              <span className="mt-0.5 block text-[11px] text-slate-400">
                {t('priceRange', {
                  upper: price.upperAmount!,
                  currency: price.currency,
                })}
              </span>
            )}
            {basis && (
              <span className="mt-0.5 block text-[11px] text-slate-400">
                {basis}
              </span>
            )}
          </>
        ) : (
          <>
            <span className="text-[15px] font-bold text-slate-700">
              {t('priceNotAnnounced')}
            </span>
            <span className="mt-1 block text-[11px] leading-relaxed text-slate-400">
              {copy.priceNotAnnouncedDescription}
            </span>
          </>
        )}
      </div>

      <FreshnessNote tour={tour} reconfirmTitle={copy.reconfirmTitle} />

      {isFilled && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-700 ring-1 ring-rose-200/60">
          {copy.filledDescription}
        </p>
      )}

      <div className="border-t border-line pt-3">
        <span className="text-[11px] text-slate-400">{t('organizer')}</span>
        <p dir="auto" className="mt-0.5 text-[13px] font-semibold text-slate-800">
          {name}
        </p>
      </div>

      {storefrontHref ? (
        <VeravoyAction href={storefrontHref} />
      ) : (
      <div className="space-y-2">
        {/* Booking leads when the tour can be bought here; the request form
            and the agency's own contacts stay beside it, unchanged. */}
        {tour.bookable && <BookAction tourId={tour.id} />}
        {phone ? (
          <a
            href={`tel:${phone}`}
            onClick={() => trackCustomEvent('tour_contact_phone_click')}
            className={cn(
              'flex w-full items-center justify-center gap-2 rounded-lg px-4 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              tour.bookable
                ? 'border border-line py-2.5 text-[12px] text-slate-700 hover:border-slate-300 hover:bg-canvas'
                : 'bg-primary py-3 text-[13px] text-primary-ink hover:bg-primary-600',
            )}
          >
            <IconPhone size={17} />
            <span dir="ltr">{phone}</span>
          </a>
        ) : (
          <p className="rounded-lg border border-line bg-canvas px-3 py-2.5 text-center text-[11px] text-slate-400">
            {t('missingPhone')}
          </p>
        )}

        {/* A request is an addition beside the direct contacts, never a gate
            in front of them. */}
        <TourRequestButton
          tour={tour}
          variant={phone || tour.bookable ? 'outline' : 'primary'}
          className="w-full"
        />

        {tour.sourceUrl && (
          <a
            href={tour.sourceUrl}
            target="_blank"
            rel="noreferrer noopener"
            onClick={() => trackCustomEvent('tour_contact_site_click')}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-line px-4 py-2.5 text-[12px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <IconWorld size={17} className="text-sky-600" />
            {t('tourWebsite')}
          </a>
        )}

        {instagram && (
          <a
            href={`https://instagram.com/${instagram.replace(/^@/, '')}`}
            target="_blank"
            rel="noreferrer noopener"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-line px-4 py-2.5 text-[12px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <IconBrandInstagram size={17} className="text-rose-500" />
            {t('instagramMessage')}
          </a>
        )}
      </div>
      )}
    </div>
  );
}

/**
 * "Book on Veravoy" — to the signed-in booking form, which sends a signed-out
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
        'flex items-center justify-center gap-2 rounded-lg bg-primary font-semibold text-primary-ink transition-colors hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        compact
          ? 'min-h-11 shrink-0 px-4 py-2.5 text-[13px]'
          : 'w-full px-4 py-3 text-[13px]',
      )}
    >
      <IconTicket size={17} aria-hidden />
      {t('action')}
    </Link>
  );
}

/**
 * The storefront's single hand-off: an absolute link to the tour on Veravoy.
 * Absolute on purpose — relative to a storefront host it would resolve to the
 * storefront's own copy of the page.
 */
function VeravoyAction({
  href,
  compact,
}: {
  href: string;
  compact?: boolean;
}) {
  const t = useTranslations('tours.detail.storefront');

  return (
    <a
      href={href}
      className={cn(
        'flex items-center justify-center gap-2 rounded-lg bg-primary font-semibold text-primary-ink transition-colors hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        compact
          ? 'min-h-11 shrink-0 px-4 py-2.5 text-[13px]'
          : 'w-full px-4 py-3 text-[13px]',
      )}
    >
      {t('action')}
      <IconArrowUpRight size={17} className="rtl:-scale-x-100" aria-hidden />
    </a>
  );
}

/**
 * The strings that tell a traveler where to go next. On the main site that is
 * the agency; on a storefront it is Veravoy, so the page never sends the
 * reader to a contact it does not show.
 */
function useDetailCopy(storefrontHref?: string) {
  const t = useTranslations('tours.detail');
  const s = useTranslations('tours.detail.storefront');
  const storefront = !!storefrontHref;

  return {
    disclaimer: storefront ? s('disclaimer') : t('disclaimer'),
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
                <span className="block text-[10px] text-slate-400">
                  {t('startsFrom')}
                </span>
              )}
              <span
                className={cn(
                  'flex items-baseline gap-1',
                  isFilled ? 'text-slate-400' : 'text-slate-900',
                )}
              >
                <span className="text-[17px] font-black">{price.amount}</span>
                <span className="text-[10px] text-slate-500">
                  {price.currency}
                </span>
              </span>
            </>
          ) : (
            <span className="text-[12px] font-semibold text-slate-500">
              {t('unknownPrice')}
            </span>
          )}
          {needsReconfirmation(tour.freshness) && (
            <span className="block text-[10px] font-medium text-amber-700">
              {copy.reconfirmShort}
            </span>
          )}
        </div>

        {storefrontHref ? (
          <VeravoyAction href={storefrontHref} compact />
        ) : (
        <div className="flex shrink-0 items-center gap-2">
          <TourRequestButton
            tour={tour}
            variant={phone || tour.bookable ? 'outline' : 'primary'}
            compact
            className="flex size-11 items-center justify-center !p-0"
          />
          {tour.bookable ? (
            <>
              {phone && (
                <a
                  href={`tel:${phone}`}
                  aria-label={t('contactAgency')}
                  onClick={() => trackCustomEvent('tour_contact_phone_click')}
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-line text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <IconPhone size={17} aria-hidden />
                </a>
              )}
              <BookAction tourId={tour.id} compact />
            </>
          ) : phone && (
            <a
              href={`tel:${phone}`}
              onClick={() => trackCustomEvent('tour_contact_phone_click')}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-[13px] font-semibold text-primary-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-[15px] font-bold text-brand-ink">{title}</h2>
        {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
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
