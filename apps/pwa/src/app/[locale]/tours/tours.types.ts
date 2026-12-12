import type { TourOrderPricing } from '@/components/booking/booking.types';
import type { TourFreshness } from '@/libs/format/format.tour';

/**
 * The B2C listing's view of a tour — mirrors the backend's public projection
 * (`PublicTour`), which is a deliberate whitelist rather than the entity.
 *
 * Intentionally *not* shared with the panel's `dashboard/tours` types: the
 * public shape is narrower on purpose (no internal ids, fingerprints or agency
 * internals) and the two must be free to diverge.
 */

/** The languages an agency's channel can publish in — mirrors `AppLocale`. */
export type PublicTourLanguage = 'fa' | 'en';

export interface PublicTourAgency {
  name: string;
  /** Primary contact path for a traveler. */
  phone?: string;
  /** Instagram handle, when the agency published one. */
  instagram?: string;
}

/** One hotel option (SKU) behind the tour's price range. */
export interface PublicTourVariant {
  id: number;
  hotelName?: string;
  hotelStars?: number;
  roomBasis?: string;
  flightType?: string;
  priceAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price: the "+ 149,900,000 تومان" part, in its own currency. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceBasis: string;
  /** Not offered on any date. */
  soldOut: boolean;
}

/** One date the tour can still be taken on. */
export interface PublicTourDeparture {
  id: number;
  /** Absent while the agency has announced no date. */
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  /** Only when the source states a price on the departure itself. */
  priceAmount?: number;
  priceCurrency?: string;
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  soldOut: boolean;
  /** Stated by the server only when few are left; absent otherwise. */
  seatsLeft?: number;
}

/**
 * The tour's destination as a resolved place, when the backend could map the
 * source's wording onto a real one (docs/engine/tour-destination-resolution.md).
 * Absent when it stayed free text — never a guess.
 */
export interface PublicTourPlace {
  cityId?: number;
  countryId?: number;
  nameEn: string;
  nameFa?: string;
}

export interface PublicTour {
  id: number;
  /** Bookable on Monno now (an open partner offer); else request/contact only. */
  bookable: boolean;
  /** This tour's page on the agency website, when one was supplied. */
  sourceUrl?: string;
  title?: string;
  /**
   * The language the agency published this tour's free text in — `title`,
   * `destination`, `origin`, `hotelName`, `flightType` and `services`. Content
   * is never translated; the listing is filtered to the active locale instead,
   * so this always matches it there (docs/engine/localization.md §"Crawled
   * content"). The detail endpoint is not filtered, so that page compares this
   * with the active locale and answers 404 when they differ.
   */
  contentLanguage: PublicTourLanguage;
  /** The source's own wording — the fallback when `place` is absent. */
  destination?: string;
  origin?: string;
  place?: PublicTourPlace;
  nights?: number;
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  services?: string[];
  images?: string[];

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
  priceBasis: string;

  /** No upcoming date, or no hotel option, is left to sell. */
  soldOut: boolean;
  freshness: TourFreshness;

  variants: PublicTourVariant[];
  /**
   * Upcoming departures, soonest first; `departureDate` is the first of them.
   * A tour that announces no date has one entry without `departureDate`.
   */
  departures: PublicTourDeparture[];
  agency: PublicTourAgency;
}

export interface PublicToursResponse {
  items: PublicTour[];
  total: number;
}

/**
 * How the destination should read for the active locale: the resolved place's
 * name when it resolved, else the source's own wording. An unresolved tour
 * still shows what the agency published, so nothing disappears from the UI
 * while alias coverage grows — and that wording is in the visitor's language,
 * because the listing only carries tours published in it.
 */
export function tourDestinationLabel(
  tour: Pick<PublicTour, 'place' | 'destination'>,
  locale: string,
): string | undefined {
  const { place } = tour;
  if (place) {
    return locale === 'fa' ? (place.nameFa ?? place.nameEn) : place.nameEn;
  }
  return tour.destination;
}

/**
 * A locale-independent identity for the destination, for anything that must
 * stay stable when the language changes (e.g. the placeholder hue). Never use
 * the localized label for this — see `TourImage`'s `toneKey`.
 */
export function tourDestinationToneKey(
  tour: Pick<PublicTour, 'place' | 'destination'>,
): string | undefined {
  return tour.place?.nameEn ?? tour.destination;
}

/**
 * The dates a card or the tour facts speak for: those still open, or every
 * date when none is. The first is the one they state, so a full date never
 * stands in front of a later one that can be taken.
 */
export function leadDepartures(
  tour: Pick<PublicTour, 'departures'>,
): PublicTourDeparture[] {
  const open = tour.departures.filter((departure) => !departure.soldOut);
  return open.length ? open : tour.departures;
}

/**
 * The browse filters a visitor controls. Content language is *not* one of
 * them — it comes from the active locale in `usePublicTours` and is not a
 * choice (docs/engine/localization.md).
 */
export interface PublicTourFilters {
  destination?: string;
  /** Structured filters; coexist with the free-text `destination` search. */
  destinationCityId?: number;
  destinationCountryId?: number;
  departureFrom?: string;
  departureTo?: string;
  limit?: number;
  offset?: number;
}

/**
 * What a traveler sends to the tour's agency. No agency, price or capacity:
 * the server resolves those from the tour itself.
 */
export interface TourRequestPayload {
  requestKey: string;
  phone: string;
  name?: string;
  message?: string;
  consent: true;
  locale: string;
}

/** All the public side ever gets back: an opaque reference and who received it. */
export interface TourRequestReceipt {
  receipt: string;
  submittedAt: string;
  agencyName: string;
}

/** Mirrors the API's bounds. */
export const TOUR_REQUEST_LIMITS = { name: 100, message: 1000 } as const;

// --- booking on Monno (E10-7; mirrors core-api `tour-order` DTOs) ---

export const TOUR_ORDER_TRAVELERS_MAX = 9;
export const TOUR_ORDER_NOTE_MAX = 1000;
/**
 * Above this the number of seats left is not told to a traveler — mirrors
 * core-api `PUBLIC_SEATS_LEFT_MAX`, for the preview, which sends every count.
 */
export const PUBLIC_SEATS_LEFT_MAX = 5;

/**
 * What the form asks before submit. The server decides path and money; a
 * foreign or mixed-currency price arrives already converted, with the listed
 * price and rates it was converted at.
 */
export interface TourOrderPreview extends TourOrderPricing {
  path: 'immediate' | 'quote';
  /** Immediate path only: the total for this party, in whole toman. */
  amountMinor: number | null;
  currencyCode: string | null;
  /** Null when the agency has not entered a capacity. */
  remainingSeats: number | null;
  seatsSufficient: boolean;
  checkoutHoldMinutes: number;
  cancellationPolicy: 'standard_package_v1';
  agencyName: string;
}

/**
 * The partner whose storefront handed the traveler off to this tour — core-api
 * `BookingIntroducer`. Display only: who is credited is decided at order time.
 */
export interface BookingIntroducer {
  displayName: string;
  /** The storefront's DNS label, for the link back to it. */
  slug: string;
}

/** No price, agency or partner: those come from the tour, account and cookie. */
export interface CreateTourOrderPayload {
  tourId: number;
  variantId?: number;
  departureId?: number;
  travelerCount: number;
  travelerNote?: string;
  requestKey: string;
  acceptPolicy: true;
}

/** All the form needs back: where the order now lives. */
export interface CreatedTourOrder {
  reference: string;
}
