import type { FilterQuery } from '@mikro-orm/core';
import type { PartnerEarningsPreview } from './dtos/partner-offer.dto';
import type { TourEntity } from 'src/tour/tour.entity';
import { publicVisibilityWhere } from 'src/tour/tour.visibility';
import {
  PARTNER_OFFER_CURRENCY,
  PartnerOfferStatus,
  partnerEarnings,
} from './partner-offer.constants';
import type { PartnerOfferEntity } from './partner-offer.entity';

/**
 * Query form of "listed to partners" (docs/engine/partner-sales.md §Agency
 * offers): `open`, the tour passes the public-listing query, and it is priced
 * in toman with a known price — the same eligibility an agency must meet to
 * open the offer. `tourWhere` lets a caller add browse filters; it must start
 * from `publicVisibilityWhere()` (directly or via `publicTourWhere`).
 */
export function listedOfferWhere(
  tourWhere: Record<string, unknown> = publicVisibilityWhere(),
): FilterQuery<PartnerOfferEntity> {
  return {
    status: PartnerOfferStatus.OPEN,
    tour: {
      ...tourWhere,
      priceCurrency: PARTNER_OFFER_CURRENCY,
      priceAmount: { $ne: null },
    },
  } as FilterQuery<PartnerOfferEntity>;
}

/**
 * What a partner earns per traveler across the tour's price range at
 * `basisPoints`, or null when the tour has no toman price to apply it to.
 * `to` is present only when the range has a distinct top.
 */
export function partnerEarningsRange(
  tour: Pick<TourEntity, 'priceAmount' | 'priceToAmount' | 'priceCurrency'>,
  basisPoints: number,
): PartnerEarningsPreview | null {
  if (
    tour.priceAmount == null ||
    tour.priceCurrency !== PARTNER_OFFER_CURRENCY
  ) {
    return null;
  }
  return {
    basisPoints,
    currency: tour.priceCurrency,
    from: partnerEarnings(tour.priceAmount, basisPoints),
    to:
      tour.priceToAmount != null && tour.priceToAmount !== tour.priceAmount
        ? partnerEarnings(tour.priceToAmount, basisPoints)
        : undefined,
  };
}
