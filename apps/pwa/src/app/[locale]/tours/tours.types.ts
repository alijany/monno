/**
 * The B2C listing's view of a tour — mirrors the backend's public projection
 * (`PublicTour`), which is a deliberate whitelist rather than the entity.
 *
 * Intentionally *not* shared with the panel's `dashboard/tours` types: the
 * public shape is narrower on purpose (no source URLs, ids, fingerprints or
 * agency internals) and the two must be free to diverge.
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

export interface PublicTour {
  id: number;
  title?: string;
  destination?: string;
  origin?: string;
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

export interface PublicTourFilters {
  destination?: string;
  departureFrom?: string;
  departureTo?: string;
  limit?: number;
  offset?: number;
}
