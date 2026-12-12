'use client';

import { PriceConversion } from '@/components/booking/booking.component.price-conversion';
import { priceText } from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { IconShieldCheck } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { TourImage } from './tours.component.image';
import {
  PublicTour,
  PublicTourDeparture,
  PublicTourVariant,
  TourOrderPreview,
  tourDestinationToneKey,
} from './tours.types';

/**
 * What is being booked, kept beside the form (Airbnb's and GetYourGuide's
 * checkout summary): the tour, who runs it, the choices made so far and the
 * money. A traveler arriving from a partner storefront has not seen monno's
 * tour page, so this card is where they confirm it is the tour they chose.
 *
 * The price follows what the server knows: the total for the party once the
 * preview has answered, the agency's quote on the quote path, and until then
 * the listed per-person price of the current choice — labelled as such, never
 * multiplied here, because conversion and the path are the server's decision.
 */
export function BookingSummary({
  tour,
  title,
  departure,
  variant,
  count,
  terms,
  signedIn,
  className,
}: {
  tour: PublicTour;
  /** The page's tour label: destination, else the tour's title. */
  title: string;
  departure?: PublicTourDeparture;
  variant?: PublicTourVariant;
  count: number;
  /** The server's preview for the current choice, when it has one. */
  terms?: TourOrderPreview;
  signedIn: boolean;
  className?: string;
}) {
  const t = useTranslations('booking.form.summary');
  const tForm = useTranslations('booking.form');
  const tCard = useTranslations('tours.card');
  const tDetail = useTranslations('tours.detail');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const formatters = {
    amount: (value: number) => format.number(value, 'integer'),
    currency: currencyName,
  };

  const departureText = departure
    ? (() => {
        const from = departure.departureDate
          ? format.dateTime(new Date(departure.departureDate), 'short')
          : departure.departureDateRaw || tForm('dateByAgency');
        const to = departure.returnDate
          ? format.dateTime(new Date(departure.returnDate), 'short')
          : departure.returnDateRaw;
        return to ? tDetail('departureSpan', { from, to }) : from;
      })()
    : undefined;

  // The listed price of what is chosen: the option's, else the date's, else
  // the tour's starting price.
  const listed =
    variant?.priceAmount != null
      ? {
          amount: variant.priceAmount,
          currency: variant.priceCurrency,
          addOnAmount: variant.priceAddOnAmount,
          addOnCurrency: variant.priceAddOnCurrency,
        }
      : !tour.variants.length && departure?.priceAmount != null
        ? {
            amount: departure.priceAmount,
            currency: departure.priceCurrency,
            addOnAmount: departure.priceAddOnAmount,
            addOnCurrency: departure.priceAddOnCurrency,
          }
        : tour.priceAmount != null
          ? {
              amount: tour.priceAmount,
              currency: tour.priceCurrency,
              addOnAmount: tour.priceAddOnAmount,
              addOnCurrency: tour.priceAddOnCurrency,
            }
          : undefined;
  const listedIsFrom = !variant && !(departure?.priceAmount != null && !tour.variants.length);

  const facts: { label: string; value?: string; empty?: boolean }[] = [
    ...(tour.departures.length
      ? [
          {
            label: tForm('departure'),
            value: departureText ?? t('notChosen'),
            empty: !departureText,
          },
        ]
      : []),
    ...(tour.variants.length
      ? [
          {
            label: t('hotel'),
            value: variant ? (variant.hotelName ?? tForm('unknownHotel')) : t('notChosen'),
            empty: !variant,
          },
        ]
      : []),
    { label: tForm('travelers'), value: tForm('travelerCount', { count }) },
  ];

  const facets = [
    tour.nights != null ? tCard('nights', { count: tour.nights }) : undefined,
    tour.origin ? tCard('flightFrom', { origin: tour.origin }) : undefined,
  ].filter(Boolean);

  return (
    <section
      aria-labelledby="booking-summary-title"
      className={cn('rounded-3xl border border-line bg-white p-4 sm:p-5', className)}
    >
      <h2 id="booking-summary-title" className="sr-only">
        {t('title')}
      </h2>

      <div className="flex items-start gap-3.5">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-slate-200 sm:size-24">
          <TourImage
            src={tour.images?.[0]}
            destination={title}
            toneKey={tourDestinationToneKey(tour)}
            alt={tCard('imageAlt', { destination: title })}
            iconClassName="size-6"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-6 text-brand-ink">
            <bdi>{title}</bdi>
          </p>
          {tour.title && tour.title !== title && (
            <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-600">
              <bdi>{tour.title}</bdi>
            </p>
          )}
          {facets.length > 0 && (
            <p className="mt-1 text-xs text-slate-600">
              <bdi>{facets.join(' · ')}</bdi>
            </p>
          )}
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-600">
        {t('organizer')}{' '}
        <bdi className="font-semibold text-slate-900">{tour.agency.name}</bdi>
      </p>

      <dl className="mt-4 flex flex-col gap-2.5 border-t border-line pt-4 text-sm">
        {facts.map(({ label, value, empty }) => (
          <div key={label} className="flex items-baseline justify-between gap-4">
            <dt className="shrink-0 text-slate-600">{label}</dt>
            <dd
              className={cn(
                'min-w-0 text-end font-semibold',
                empty ? 'font-normal text-slate-500' : 'text-slate-900',
              )}
            >
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 border-t border-line pt-4" aria-live="polite">
        {terms?.path === 'immediate' && terms.amountMinor != null && terms.seatsSufficient ? (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-sm font-bold text-slate-900">{t('total')}</p>
              <p className="text-xl font-black tracking-tight text-slate-900">
                {format.number(terms.amountMinor, 'integer')}{' '}
                <span className="text-sm font-medium text-slate-600">
                  {currencyName(terms.currencyCode ?? 'IRT')}
                </span>
              </p>
            </div>
            <PriceConversion pricing={terms} className="mt-2" />
          </>
        ) : terms?.path === 'quote' && terms.seatsSufficient ? (
          <>
            <p className="text-sm font-bold text-slate-900">{t('quotePrice')}</p>
            {listed && (
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {t('listedPerPerson', { price: priceText(listed, formatters) })}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-sm text-slate-600">
                {listedIsFrom ? t('fromPerPerson') : t('perPerson')}
              </p>
              <p className="text-end text-sm font-bold text-slate-900">
                {listed ? priceText(listed, formatters) : tForm('priceByAgency')}
              </p>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-slate-600">
              {signedIn ? t('totalAfterChoice') : t('totalAfterSignIn')}
            </p>
          </>
        )}
      </div>

      <p className="mt-4 flex items-start gap-2 rounded-2xl bg-surface-soft px-3 py-2.5 text-xs leading-5 text-slate-700">
        <IconShieldCheck className="mt-0.5 size-4 shrink-0 text-primary-700" aria-hidden />
        {t('role')}
      </p>
    </section>
  );
}
