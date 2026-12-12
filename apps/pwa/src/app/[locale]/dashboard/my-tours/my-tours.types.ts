import { TourFreshness } from '@/libs/format/format.tour';
import type { CatalogHotel } from '@/libs/hotels/hotels.types';
import {
  priceBasisValues,
  TourPriceBasis,
} from '@/components/pricing-settings/pricing-settings.types';

export { priceBasisValues };
export type { TourPriceBasis };

export type { CatalogHotel };

/**
 * The agency's own tours (E4-4). Mirrors `MyTour` on the server — the
 * agency-facing projection, which deliberately carries neither the extraction
 * internals (`raw`, `fingerprint`, destination resolution) nor any agency
 * field, since the reader *is* the agency.
 */

/** Where a row came from. `other` never occurs today — telegram/bot are parked. */
export type MyTourSource = 'website' | 'manual' | 'other';

/** Why a tour of the agency's own isn't on monno.ir (tour-level reasons). */
export type TourListingBlocker = 'departed' | 'source-removed';

export type MyTourQualityIssue =
  | 'missing-date'
  | 'missing-price'
  | 'missing-image';

export type MyToursView =
  | 'active'
  | 'attention'
  | 'on-sale'
  | 'sold-out'
  | 'closed';

export type MyToursSort = 'departure' | 'newest' | 'updated';

export interface MyTourVariant {
  id: number;
  /** The text the option was saved with — what travelers and orders show. */
  hotelName?: string;
  /** The catalog hotel it offers, when one was selected. */
  hotel?: CatalogHotel;
  hotelStars?: number;
  roomBasis?: string;
  priceAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price: the "+ 149,900,000 تومان" part, in its own currency. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  /** Switched off for every date. */
  soldOut: boolean;
  /** Set once a person has stated it; the crawl then leaves it alone. */
  soldOutConfirmedAt?: string;
}

/** One hotel option as the agency enters it — capacity has its own door. */
export interface MyTourVariantPayload {
  /** A catalog hotel; the server decides the text a new selection is saved with. */
  hotelId?: number;
  hotelName?: string;
  hotelStars?: number;
  roomBasis?: string;
  priceAmount?: number;
}

export interface MyTour {
  id: number;
  source: MyTourSource;
  sourceUrl?: string;

  title?: string;
  destination?: string;
  destinationCityId?: number;
  origin?: string;
  originCityId?: number;
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  nights?: number;
  /** Gallery order, cover first. Hotlinked on a crawled tour, ours on a manual one. */
  images: string[];

  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;

  priceAmount?: number;
  priceToAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price; the top of the range's add-on shares its currency. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceToAddOnAmount?: number;
  priceBasis: TourPriceBasis;

  /** Worked out by the server: no upcoming date or no hotel option is left. */
  soldOut: boolean;
  /** The same freshness answer travelers get for this tour. */
  freshness: TourFreshness;

  variants: MyTourVariant[];
  /**
   * Its upcoming dates, soonest first, each with its own capacity; a tour that
   * announces no date has one entry without `departureDate`. Empty once every
   * date has passed.
   */
  departures: MyTourDeparture[];

  /**
   * Whether the agency owns this tour's **content** — fields, hotel options and
   * photos. False for crawled rows, whose content the crawl re-derives.
   *
   * There is no companion flag for capacity on purpose: capacity is theirs on
   * every tour, so the flip is always offered.
   */
  canEditContent: boolean;
  listedPublicly: boolean;
  listingBlocker?: TourListingBlocker;
  qualityIssues: MyTourQualityIssue[];
  /** The tour's offer to sales partners, or null when it was never opened. */
  partnerOffer: MyTourPartnerOffer | null;

  updatedAt: string;
}

/** Mirrors core-api `MyTourDeparture`: one date and everything known of its capacity. */
export interface MyTourDeparture {
  id: number;
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  /** The flag the agency, or its own website, set. */
  markedSoldOut: boolean;
  /** Set once a person stated the flag; the crawl then leaves it alone. */
  soldOutConfirmedAt?: string;
  /** Flagged, or every counted seat is held. */
  soldOut: boolean;
  /** Seats Monno may sell; null is no count. `remaining` is null with it. */
  capacity: number | null;
  held: number;
  remaining: number | null;
}

/** Mirrors the API's sanity bound. */
export const MY_TOUR_SEATS_MAX = 10_000;

export interface SetSeatsPayload {
  departureId: number;
  capacity: number | null;
}

// --- partner offers (E10-2; mirrors core-api `partner-offer`) ---

export type PartnerOfferStatus = 'open' | 'closed';

export interface MyTourPartnerOffer {
  status: PartnerOfferStatus;
  commissionBasisPoints: number;
}

export type PartnerOfferIneligibility =
  | 'tour_not_listed'
  | 'currency_unsupported'
  | 'price_unknown';

export interface PartnerOfferState {
  offer: {
    status: PartnerOfferStatus;
    commissionBasisPoints: number;
    rateChangedAt: string;
    cancellationPolicy: 'standard_package_v1';
    policyAcceptedAt: string;
    openedAt: string;
    closedAt?: string;
    /** The tour's own instant-checkout choice; null follows the agency. */
    instantCheckout: boolean | null;
  } | null;
  eligibility: { eligible: boolean; reason?: PartnerOfferIneligibility };
  listedToPartners: boolean;
  /** Per-traveler earnings across the price range, computed by the server. */
  preview: {
    basisPoints: number;
    currency: string;
    from: number;
    to?: number;
  } | null;
  instantCheckout: InstantCheckoutState;
}

/**
 * Why a choice needs the agency's quote even with instant checkout on
 * (core-api `InstantCheckoutBlocker`), in the order to fix them.
 */
export type InstantCheckoutBlocker = 'date' | 'basis' | 'price' | 'rate' | 'sold_out';

/**
 * How the tour's bookings arrive (core-api `OfferInstantCheckoutState`).
 * `choices` are its active hotel options, or without options its bookable
 * dates; `payable` of them are paid at once.
 */
export interface InstantCheckoutState {
  on: boolean;
  agencyDefault: boolean;
  choices: number;
  payable: number;
  blockers: InstantCheckoutBlocker[];
}

export interface PutPartnerOfferPayload {
  commissionBasisPoints: number;
  acceptPolicy?: boolean;
}

/**
 * The currencies an offer's price may be stated in: those the server converts
 * to toman (core-api `CONVERTIBLE_CURRENCIES`).
 */
export const PARTNER_OFFER_CURRENCIES = ['IRT', 'IRR', 'USD', 'EUR', 'AED'];

/** Whether every part of the tour's price converts to toman. */
export const priceConvertsToToman = (tour: MyTour) =>
  PARTNER_OFFER_CURRENCIES.includes(tour.priceCurrency) &&
  (!tour.priceAddOnCurrency ||
    PARTNER_OFFER_CURRENCIES.includes(tour.priceAddOnCurrency));

/**
 * Whether partners can see an open offer, from what the card already holds:
 * the same public-listing answer travelers get, plus a known price the server
 * can convert to toman.
 */
export const partnerOfferVisible = (tour: MyTour) =>
  tour.partnerOffer?.status === 'open' &&
  tour.listedPublicly &&
  tour.priceAmount != null &&
  priceConvertsToToman(tour);

export interface MyToursResponse {
  /** `null` before the agency is registered — an ordinary setup state. */
  agencyStatus: 'pending' | 'active' | 'suspended' | null;
  items: MyTour[];
  total: number;
}

/** One date as the form sends it; ISO instants pinned to the business day. */
export interface MyTourDeparturePayload {
  departureDate: string;
  returnDate?: string;
}

/** Fields an agency may set on a tour it enters by hand. */
export interface MyTourPayload {
  /** This tour's own page on the agency website; null removes a previous URL. */
  sourceUrl?: string | null;
  title?: string;
  destination?: string;
  destinationCityId?: number;
  origin?: string;
  originCityId?: number;
  flightType?: string;
  hotelName?: string;
  hotelStars?: number;
  nights?: number;
  /**
   * Every date the tour leaves on, as a complete set; the server keeps the
   * rows of dates still listed, so their seats and bookings survive an edit.
   */
  departures?: MyTourDeparturePayload[];
  priceAmount?: number;
  /** The tour's currency; every option is priced in it too. */
  priceCurrency?: string;
  /** Mixed-currency price's second part, for the tour and every option. Null clears it. */
  priceAddOnAmount?: number | null;
  priceAddOnCurrency?: string | null;
  priceBasis?: TourPriceBasis;
  /**
   * The complete set of hotel options. Present ⇒ they become exactly this;
   * unchanged rows keep their id and their sold-out switch, because the
   * server merges on the hotel+room pair rather than rebuilding.
   */
  variants?: MyTourVariantPayload[];
}

export interface SetDeparturesAvailabilityPayload {
  departureIds: number[];
  soldOut: boolean;
}

export interface SetVariantAvailabilityPayload {
  soldOut: boolean;
}

/**
 * A blocker that no longer has anything to do with capacity: the tour has
 * either flown or vanished from the source, so offering «پر شد» on it asks the
 * agency to maintain a row nobody can book.
 */
export const isTerminalBlocker = (blocker?: TourListingBlocker) =>
  blocker === 'departed' || blocker === 'source-removed';

// --- photos (E4-4) ---------------------------------------------------------

/**
 * Mirrors `tour.constants.ts`. The server owns these rules; repeating them here
 * only spares a round trip for a file that was never going to be accepted, so
 * the wording must match what the server would have said.
 */
export const TOUR_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const TOUR_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const TOUR_IMAGE_MAX_COUNT = 6;

/** Why a picked file can't be uploaded. A code — the caller does the wording. */
export type TourImageProblem = 'tooMany' | 'badType' | 'tooLarge';

/** `undefined` = the file is fine. */
export function tourImageProblem(
  file: File,
  alreadyHave: number,
): TourImageProblem | undefined {
  if (alreadyHave >= TOUR_IMAGE_MAX_COUNT) return 'tooMany';
  if (!TOUR_IMAGE_TYPES.includes(file.type)) return 'badType';
  if (file.size > TOUR_IMAGE_MAX_BYTES) return 'tooLarge';
  return undefined;
}
