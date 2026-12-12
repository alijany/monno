import { IsArray, IsInt } from 'class-validator';
import type { PartnerEarningsPreview } from 'src/partner-offer/dtos/partner-offer.dto';
import type {
  PartnerOfferIneligibility,
  PartnerOfferPolicy,
} from 'src/partner-offer/partner-offer.constants';
import {
  PublicToursQueryDto,
  type PublicTourPlace,
} from 'src/tour/dtos/public-tour.dto';
import type { TourPriceBasis } from 'src/tour/tour.constants';
import type { TourListingBlocker } from 'src/tour/tour.visibility';

/**
 * The partner catalog's browse filters. The public listing's DTO, so the
 * fields validate identically; the catalog honours `destination`,
 * `departureFrom`, `departureTo`, `limit` and `offset` and nothing else —
 * in particular it is not filtered by content language.
 */
export class PartnerCatalogQueryDto extends PublicToursQueryDto {}

/** The complete selection in its new order. */
export class ReorderSelectionDto {
  @IsArray()
  @IsInt({ each: true })
  offerIds: number[];
}

/** The tour as a partner judges whether to promote it. */
export interface PartnerTourSummary {
  id: number;
  title?: string;
  destination?: string;
  place?: PublicTourPlace;
  origin?: string;
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  nights?: number;
  image?: string;
}

export interface PartnerOfferPrice {
  from?: number;
  to?: number;
  currency: string;
  /**
   * Mixed-currency price (docs/engine/tour-variants-and-pricing.md
   * §Mixed-currency prices): the second component of `from`, and of `to`
   * when present, in `addOnCurrency`.
   */
  addOn?: number;
  addOnTo?: number;
  addOnCurrency?: string;
  basis: TourPriceBasis;
}

/**
 * One catalog card. Carries commission and earnings, so it exists only on
 * partner-authenticated routes — never on a public one.
 */
/**
 * How a traveler sent to this tour books it (docs/engine/partner-sales.md
 * §Bookings): `pay_now` for every choice, `mixed` when some choices need the
 * agency's quote, `quote` when every booking waits for one.
 */
export type PartnerBookingPath = 'pay_now' | 'mixed' | 'quote';

export interface PartnerCatalogItem {
  offerId: number;
  tour: PartnerTourSummary;
  agencyName: string;
  price: PartnerOfferPrice;
  /** No upcoming date or no hotel option is left to sell. */
  soldOut: boolean;
  services?: string[];
  cancellationPolicy: PartnerOfferPolicy;
  commissionBasisPoints: number;
  /**
   * Per traveler, in toman. Null only while a foreign or mixed-currency
   * price has no current exchange rate.
   */
  earnings: PartnerEarningsPreview | null;
  bookingPath: PartnerBookingPath;
  selected: boolean;
}

export interface PartnerCatalogResponse {
  items: PartnerCatalogItem[];
  total: number;
}

/**
 * Why a selected offer is not currently listed to partners: the agency closed
 * it, or the reason the listing gives (the tour's own blocker, the agency's
 * account, then the offer's price requirements). `not_listed` is the fallback
 * should the query refuse a row none of the named reasons explain.
 */
export type PartnerSelectionUnavailableReason =
  | 'closed'
  | TourListingBlocker
  | 'agency_inactive'
  | Exclude<PartnerOfferIneligibility, 'tour_not_listed'>
  | 'not_listed';

export interface PartnerSelectionItem {
  offerId: number;
  position: number;
  selectedAt: string;
  available: boolean;
  reason?: PartnerSelectionUnavailableReason;
  tour: PartnerTourSummary;
  agencyName: string;
  price: PartnerOfferPrice;
  commissionBasisPoints: number;
  /** Null when the tour has lost the toman price earnings are computed from. */
  earnings: PartnerEarningsPreview | null;
  bookingPath: PartnerBookingPath;
}

export interface PartnerSelectionResponse {
  items: PartnerSelectionItem[];
}
