'use client';

import { priceText } from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import {
  PartnerEarnings,
  PartnerOfferPrice,
  PartnerTourSummary,
} from './partner.types';

/**
 * How the offers and selection tabs say a tour's facts. Every amount here is
 * one the server computed; this only formats it — the client does no money
 * arithmetic (brief 026 §3.4).
 */
export function usePartnerTourFormat() {
  const t = useTranslations('partner.tour');
  const format = useFormatter();
  const locale = useLocale();
  const currencyName = useCurrencyFormatter();

  const toDate = (iso?: string | null): Date | undefined => {
    if (!iso) return undefined;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? undefined : date;
  };

  const day = (iso?: string | null, raw?: string | null) => {
    const date = toDate(iso);
    return date ? format.dateTime(date, 'dayMonth') : raw?.trim() || undefined;
  };

  const range = (
    from: number,
    to: number | null | undefined,
    currency: string,
  ) =>
    to == null || to === from
      ? t('amount', {
          amount: format.number(from, 'integer'),
          currency: currencyName(currency),
        })
      : t('range', {
          from: format.number(from, 'integer'),
          to: format.number(to, 'integer'),
          currency: currencyName(currency),
        });

  return {
    headline: (tour: PartnerTourSummary) =>
      tour.title?.trim() || destination(tour, locale) || t('untitled'),

    destination: (tour: PartnerTourSummary) => destination(tour, locale),

    dates: (tour: PartnerTourSummary): string => {
      const from = toDate(tour.departureDate);
      const to = toDate(tour.returnDate);
      if (from && to) return format.dateTimeRange(from, to, 'dayMonth');
      const fromText = day(tour.departureDate, tour.departureDateRaw);
      const toText = day(tour.returnDate, tour.returnDateRaw);
      if (fromText && toText) {
        return t('dateRange', { from: fromText, to: toText });
      }
      return fromText ?? toText ?? t('dateUnknown');
    },

    nights: (nights?: number | null) =>
      nights == null ? undefined : t('nights', { count: nights }),

    price: (price: PartnerOfferPrice) => {
      if (price.from == null) return t('priceUnknown');
      if (price.addOn == null || !price.addOnCurrency) {
        return range(price.from, price.to, price.currency);
      }
      // Mixed-currency price: each end is "amount currency + add-on".
      const text = (amount: number, addOnAmount?: number | null) =>
        priceText(
          {
            amount,
            currency: price.currency,
            addOnAmount,
            addOnCurrency: price.addOnCurrency,
          },
          { amount: (value) => format.number(value, 'integer'), currency: currencyName },
        );
      const from = text(price.from, price.addOn);
      return price.to == null
        ? from
        : t('rangeMixed', { from, to: text(price.to, price.addOnTo) });
    },

    earnings: (earnings: PartnerEarnings) =>
      range(earnings.from, earnings.to, earnings.currency),

    basis: (price: PartnerOfferPrice) => t(`priceBasis.${price.basis}`),

    rate: (basisPoints: number) =>
      format.number(basisPoints / 10000, {
        style: 'percent',
        maximumFractionDigits: 2,
      }),
  };
}

/** The resolved place in the reader's language, else the source's own text. */
function destination(
  tour: PartnerTourSummary,
  locale: string,
): string | undefined {
  const { place } = tour;
  if (place) {
    return locale === 'fa' ? (place.nameFa ?? place.nameEn) : place.nameEn;
  }
  return tour.destination?.trim() || undefined;
}
