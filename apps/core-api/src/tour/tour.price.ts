import type { PriceParts } from 'src/exchange-rate/exchange-rate.convert';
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
