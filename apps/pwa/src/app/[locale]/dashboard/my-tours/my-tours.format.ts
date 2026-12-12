'use client';

import {
  addOnText,
  formatTourPrice,
  type FormattedPrice,
} from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { useFormatter, useTranslations } from 'next-intl';
import {
  MyTour,
  MyTourSource,
  TourListingBlocker,
  TourPriceBasis,
} from './my-tours.types';

/**
 * Everything on this screen that a reader reads rather than a machine stores.
 *
 * It is a hook rather than the plain functions it replaces because every one of
 * these strings depends on the active locale: `Intl` resolves `fa` to Persian
 * digits *and* the Jalali calendar on its own, so a tour departing on the same
 * instant reads «۱۴ شهریور» here and "5 September" under `en` with no branching
 * — the same reasoning `useCostFormatter` in `libs/format/format.util.ts`
 * already applies to money.
 *
 * It lives in the domain rather than `libs/` because my-tours is the only
 * reader. What genuinely is shared with the public listing — price assembly,
 * availability tones, stars — stays in `libs/format/format.tour.ts`.
 */
export function useMyTourFormat() {
  const t = useTranslations('dashboard.myTours');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();

  /** A date we can render, or nothing — never an "Invalid Date". */
  const toDate = (iso?: string): Date | undefined => {
    if (!iso) return undefined;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? undefined : date;
  };

  const day = (iso?: string, raw?: string): string | undefined => {
    const date = toDate(iso);
    // Falls back to the source's own wording when we never parsed a date, so a
    // tour the crawl only half-understood still says what its site said.
    return date ? format.dateTime(date, 'dayMonth') : raw?.trim() || undefined;
  };

  const amount = (value: number, currency?: string) =>
    t('card.price', {
      amount: format.number(value, 'integer'),
      currency: currencyName(currency),
    });

  const price = (tour: MyTour): FormattedPrice =>
    formatTourPrice(tour, {
      amount: (value) => format.number(value, 'integer'),
      currency: currencyName,
    });

  return {
    /** Invariant 4: a value nobody stated says so, and is never guessed. */
    unknown: t('unknown'),

    /** What the agency would recognise this row by. Never invented. */
    headline: (tour: MyTour) =>
      tour.title?.trim() || tour.destination?.trim() || t('untitled'),

    availabilityLabel: (soldOut: boolean) =>
      soldOut ? t('availability.soldOut') : t('availability.onSale'),

    /** Undefined when the source never said — the caller then omits the line. */
    priceBasisLabel: (basis?: TourPriceBasis) =>
      !basis || basis === 'unknown' ? undefined : t(`priceBasis.${basis}`),

    sourceLabel: (source: MyTourSource) => t(`source.${source}`),
    sourceHint: (source: MyTourSource) => t(`source.${source}Hint`),

    blockerLabel: (blocker: TourListingBlocker) =>
      blocker === 'source-removed'
        ? t('blocker.sourceRemoved')
        : t('blocker.departed'),

    nights: (nights?: number) =>
      nights == null ? undefined : t('card.nights', { count: nights }),

    /** "۱۴ تا ۲۰ شهریور" — a trip is a span, so it reads as one. */
    dateRange: (
      departure: { iso?: string; raw?: string },
      arrival: { iso?: string; raw?: string },
    ): string | undefined => {
      const from = toDate(departure.iso);
      const to = toDate(arrival.iso);
      // `Intl` says the span better than we can: it drops the repeated month
      // when both ends share one, in whichever calendar the locale reads.
      if (from && to) return format.dateTimeRange(from, to, 'dayMonth');

      const fromText = day(departure.iso, departure.raw);
      const toText = day(arrival.iso, arrival.raw);
      if (!fromText) return toText;
      if (!toText) return fromText;
      return t('card.dateRange', { from: fromText, to: toText });
    },

    /** "۱۰ روز پیش". Undefined for a stamp in the future — we don't guess. */
    relativeTime: (iso?: string): string | undefined => {
      const date = toDate(iso);
      const now = new Date();
      if (!date || date.getTime() > now.getTime()) return undefined;
      return format.relativeTime(date, now);
    },

    /** Localized amounts, still assembled by the rule the public listing uses. */
    price,

    /**
     * The tour's price as one line — a single amount, a range across hotel
     * options, either with a second-currency add-on — or undefined when the
     * source never stated one (the caller says «قیمت نامشخص»).
     */
    priceText: (tour: MyTour): string | undefined => {
      const value = price(tour);
      if (!value.known) return undefined;
      if (value.addOn) {
        const from = `${value.amount} ${value.currency} ${addOnText(value.addOn)}`;
        if (!value.upperAmount) return from;
        const to = `${value.upperAmount} ${value.currency}${
          value.upperAddOn ? ` ${addOnText(value.upperAddOn)}` : ''
        }`;
        return t('card.priceRangeMixed', { from, to });
      }
      return value.upperAmount
        ? t('card.priceRange', {
            from: value.amount,
            to: value.upperAmount,
            currency: value.currency,
          })
        : t('card.price', { amount: value.amount, currency: value.currency });
    },

    /** One price as plain text — a variant row, or a form's derived preview. */
    amount,

    /** The same span the listing shows: "از … تا …", or one amount when equal. */
    range: (min: number, max: number, currency?: string) =>
      min === max
        ? amount(min, currency)
        : t('card.priceRange', {
            from: format.number(min, 'integer'),
            to: format.number(max, 'integer'),
            currency: currencyName(currency),
          }),
  };
}
