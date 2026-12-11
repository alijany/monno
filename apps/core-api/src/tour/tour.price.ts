import type { PriceParts } from 'src/exchange-rate/exchange-rate.convert';
import { TourPriceBasis } from './tour.constants';
import type { TourDepartureEntity } from './tour-departure.entity';
import type { TourVariantEntity } from './tour-variant.entity';
import type { TourEntity } from './tour.entity';

type TourPrice = Pick<
  TourEntity,
  | 'priceAmount'
  | 'priceToAmount'
  | 'priceCurrency'
  | 'priceAddOnAmount'
  | 'priceAddOnCurrency'
  | 'priceToAddOnAmount'
>;

type VariantPrice = Pick<
  TourVariantEntity,
  'priceAmount' | 'priceCurrency' | 'priceAddOnAmount' | 'priceAddOnCurrency'
>;

/** A tour's starting price ("از قیمت") as price parts. */
export function tourPriceParts(tour: TourPrice): PriceParts {
  return {
    amount: tour.priceAmount,
    currency: tour.priceCurrency,
    addOnAmount: tour.priceAddOnAmount,
    addOnCurrency: tour.priceAddOnCurrency,
  };
}

/** Whether the tour's price spans several options with a distinct top. */
export function hasPriceRange(tour: TourPrice): boolean {
  return (
    tour.priceToAmount != null &&
    (tour.priceToAmount !== tour.priceAmount ||
      (tour.priceToAddOnAmount ?? null) !== (tour.priceAddOnAmount ?? null))
  );
}

/** The top of the tour's range as price parts; it shares the start's currencies. */
export function tourPriceToParts(tour: TourPrice): PriceParts {
  return {
    amount: tour.priceToAmount,
    currency: tour.priceCurrency,
    addOnAmount: tour.priceToAddOnAmount,
    addOnCurrency: tour.priceAddOnCurrency,
  };
}

export function variantPriceParts(variant: VariantPrice): PriceParts {
  return {
    amount: variant.priceAmount,
    currency: variant.priceCurrency,
    addOnAmount: variant.priceAddOnAmount,
    addOnCurrency: variant.priceAddOnCurrency,
  };
}

/** The price a source states on one departure itself. */
export function departurePriceParts(
  departure: Pick<
    TourDepartureEntity,
    'priceAmount' | 'priceCurrency' | 'priceAddOnAmount' | 'priceAddOnCurrency'
  >,
): PriceParts {
  return {
    amount: departure.priceAmount,
    currency: departure.priceCurrency,
    addOnAmount: departure.priceAddOnAmount,
    addOnCurrency: departure.priceAddOnCurrency,
  };
}

/**
 * What `source`'s price is for. A basis the source states wins; a hotel option
 * that states none is priced like its tour, whose basis the agency gave once
 * for the whole tour. Still unknown on a crawled tour, it reads as the agency's
 * default (E10-12). A hand-entered tour's «نامشخص» was a choice and stays.
 * `tour.agency` must be loaded.
 */
export function effectivePriceBasis(
  source: { priceBasis: TourPriceBasis },
  tour: Pick<TourEntity, 'priceBasis' | 'sourceChannel' | 'agency'>,
): TourPriceBasis {
  if (source.priceBasis !== TourPriceBasis.UNKNOWN) return source.priceBasis;
  if (tour.priceBasis !== TourPriceBasis.UNKNOWN) return tour.priceBasis;
  return tour.sourceChannel
    ? tour.agency.defaultPriceBasis
    : TourPriceBasis.UNKNOWN;
}

/**
 * The price a booking is placed against: the chosen option's; without options
 * the chosen departure's own stated price, else a single-priced tour's. A tour
 * whose price is a range lists no one price. With options a departure price is
 * display-only.
 */
export function listedParts(
  tour: TourPrice,
  variant: VariantPrice | null,
  departure:
    | Pick<
        TourDepartureEntity,
        | 'priceAmount'
        | 'priceCurrency'
        | 'priceAddOnAmount'
        | 'priceAddOnCurrency'
      >
    | null
    | undefined,
): PriceParts | null {
  let parts: PriceParts;
  if (variant) {
    parts = variantPriceParts(variant);
  } else if (departure?.priceAmount != null) {
    parts = departurePriceParts(departure);
  } else if (hasPriceRange(tour)) {
    return null;
  } else {
    parts = tourPriceParts(tour);
  }
  return parts.amount == null ? null : parts;
}
