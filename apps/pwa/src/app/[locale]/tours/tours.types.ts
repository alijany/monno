/**
 * The B2C listing's view of a tour — mirrors the backend's public projection
 * (`PublicTour`), which is a deliberate whitelist rather than the entity.
 *
 * Intentionally *not* shared with the panel's `dashboard/tours` types: the
 * public shape is narrower on purpose (no internal ids, fingerprints or agency
 * internals) and the two must be free to diverge.
 */

export type PublicTourCapacity = 'available' | 'filled' | 'unknown';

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
  priceBasis: string;
  capacityStatus: PublicTourCapacity;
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
  /** This tour's page on the agency website, when one was supplied. */
  sourceUrl?: string;
  title?: string;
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
  priceBasis: string;

  capacityStatus: PublicTourCapacity;
  capacityConfirmedAt?: string;

  variants: PublicTourVariant[];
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
 * while alias coverage grows.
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
