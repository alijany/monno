import type { FilterQuery } from '@mikro-orm/core';
import {
  CONVERTIBLE_CURRENCIES,
  TOMAN,
} from 'src/exchange-rate/exchange-rate.constants';
import { RateTable, toToman } from 'src/exchange-rate/exchange-rate.convert';
import type { PartnerEarningsPreview } from './dtos/partner-offer.dto';
import type { TourEntity } from 'src/tour/tour.entity';
import {
  hasPriceRange,
  tourPriceParts,
  tourPriceToParts,
} from 'src/tour/tour.price';
import { publicVisibilityWhere } from 'src/tour/tour.visibility';
import { PartnerOfferStatus, partnerEarnings } from './partner-offer.constants';
import type { PartnerOfferEntity } from './partner-offer.entity';

/**
 * Query form of "listed to partners" (docs/engine/partner-sales.md §Agency
 * offers): `open`, the tour passes the public-listing query, and it has a
 * known price in a currency that converts to toman — toman itself, or a
 * foreign or mixed-currency price (docs/engine/tour-variants-and-pricing.md
 * §Mixed-currency prices). Whether a foreign rate is current is decided per
 * price, where money is computed. `tourWhere` lets a caller add browse
 * filters; it must start from `publicVisibilityWhere()` (directly or via
 * `publicTourWhere`).
 */
export function listedOfferWhere(
  tourWhere: Record<string, unknown> = publicVisibilityWhere(),
): FilterQuery<PartnerOfferEntity> {
  return {
    status: PartnerOfferStatus.OPEN,
    tour: {
      ...tourWhere,
      priceCurrency: { $in: [...CONVERTIBLE_CURRENCIES] },
      priceAmount: { $ne: null },
    },
  } as FilterQuery<PartnerOfferEntity>;
}

type PricedTour = Pick<
  TourEntity,
  | 'priceAmount'
  | 'priceToAmount'
  | 'priceCurrency'
  | 'priceAddOnAmount'
  | 'priceAddOnCurrency'
  | 'priceToAddOnAmount'
>;

/**
 * What a partner earns per traveler, in toman, across the tour's price range
 * at `basisPoints`, or null when the price does not convert to toman at
 * `rates`. `to` is present only when the range has a distinct top.
 */
export function partnerEarningsRange(
  tour: PricedTour,
  basisPoints: number,
  rates: RateTable,
): PartnerEarningsPreview | null {
  const from = toToman(tourPriceParts(tour), rates);
  if (!from) return null;
  const to = hasPriceRange(tour)
    ? toToman(tourPriceToParts(tour), rates)
    : null;
  return {
    basisPoints,
    currency: TOMAN,
    from: partnerEarnings(from.amount, basisPoints),
    to: to ? partnerEarnings(to.amount, basisPoints) : undefined,
  };
}
