import type { CatalogHotel, HotelMatchReason } from '@/libs/hotels/hotels.types';

export type TourSourceStatus = 'active' | 'candidate_removed' | 'removed';
export type TourChannel =
  | 'website'
  | 'telegram'
  | 'instagram'
  | 'bot'
  | 'manual';

export interface TourAgency {
  id: number;
  name: string;
  status: string;
}

/**
 * One sellable SKU (flight + hotel option) under a tour (M2.5). The tour
 * itself is the product — a price *range* over its variants.
 */
export interface TourVariant {
  id: number;
  variantKey: string;
  /** The text the option was saved with — what travelers and orders show. */
  hotelName?: string;
  /** The catalog hotel it offers, when one was selected. */
  hotel?: CatalogHotel | null;
  hotelMatch?: 'matched' | HotelMatchReason | null;
  hotelStars?: number;
  roomBasis?: string;
  flightType?: string;
  priceAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price: the "+ 149,900,000 تومان" part, in its own currency. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceBasis: string;
  soldOut: boolean;
  sortOrder?: number;
  sourceStatus: TourSourceStatus;
}

export interface TourDeparture {
  id: number;
  departureDate?: string | null;
  /** Marked full; a date whose counted seats are gone is not marked. */
  soldOut: boolean;
  sourceStatus: TourSourceStatus;
}

/**
 * Whether the tour's free-text destination could be mapped onto a real place
 * (docs/engine/tour-destination-resolution.md §3). `ambiguous`/`unmatched` are
 * the review queue — the destination stayed unresolved rather than being
 * pinned to a guessed city.
 */
export type TourLocationResolution =
  | 'pending'
  | 'resolved'
  | 'ambiguous'
  | 'unmatched';

/** One place an ambiguous destination could have meant. */
export interface TourLocationCandidate {
  kind: 'city' | 'country';
  id: number;
  geonameId: number;
  name: string;
}

/** A resolved place as the admin API serializes it. */
export interface TourPlaceRef {
  id: number;
  nameEn: string;
  nameFa?: string;
}

export interface Tour {
  id: number;
  agency: TourAgency;
  channel: TourChannel;
  externalId?: string;
  sourceUrl?: string;
  images?: string[];
  title?: string;
  /** The source's own wording — the fallback when nothing resolved. */
  destination?: string;
  destinationCity?: TourPlaceRef;
  destinationCountry?: TourPlaceRef;
  destinationResolution?: TourLocationResolution;
  /** Populated only for `ambiguous` — the colliding places. */
  destinationResolutionCandidates?: TourLocationCandidate[];
  origin?: string;
  /** Resolved departure city; absent when the origin text did not resolve. */
  originCity?: TourPlaceRef;
  /** Denormalized only when the tour has exactly one hotel option (M2.5). */
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  nights?: number;
  services?: string[];
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  /**
   * Every date row, past and removed ones included. A tour that announces no
   * date has one row without `departureDate`.
   */
  departures?: TourDeparture[];
  /** Starting price ("از قیمت") — the cheapest variant when variants exist. */
  priceAmount?: number;
  /** Top of the price range (dearest variant). Absent when no range exists. */
  priceToAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price; the top of the range's add-on shares its currency. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceToAddOnAmount?: number;
  priceBasis: string;
  /** Worked out by the server from its dates and hotel options. */
  soldOut: boolean;
  sourceSeenAt: string;
  sourceStatus: TourSourceStatus;
  fingerprint?: string;
  variants?: TourVariant[];
  created_at: string;
  updated_at: string;
}

export interface ToursResponse {
  items: Tour[];
  total: number;
}

export interface TourHotelReview {
  hotelText: string | null;
  canConfirm: boolean;
  suggestions: { id: number; name: string }[];
  confirmedHotel?: { id: number; name: string };
}

export function activeTourVariants(tour: Tour) {
  return (tour.variants ?? []).filter(({ sourceStatus }) => sourceStatus !== 'removed');
}

export function tourHotelLinkCounts(variants: TourVariant[]) {
  const judged = variants.filter(({ hotelMatch }) => !!hotelMatch);
  return { linked: judged.filter(({ hotel }) => !!hotel).length, total: judged.length };
}

export interface AgenciesResponse {
  items: TourAgency[];
  total: number;
}

/** A hotel option entered manually — mirrors the backend's `TourVariantDto`. */
export interface CreateTourVariantDto {
  /** A catalog hotel the tour's agency may select; the server checks it. */
  hotelId?: number;
  hotelName?: string;
  hotelStars?: number;
  roomBasis?: string;
  priceAmount?: number;
  priceCurrency?: string;
  /** Mixed-currency price's second part; null clears it. */
  priceAddOnAmount?: number | null;
  priceAddOnCurrency?: string | null;
}

export interface CreateTourDto {
  agencyId: number;
  title?: string;
  destination?: string;
  /**
   * Structured destination from the city picker. Wins over `destination` —
   * a picked city is a stated fact, not text to be resolved
   * (docs/engine/tour-destination-resolution.md §6).
   */
  destinationCityId?: number;
  origin?: string;
  /** Picked departure city; wins over `origin`, like the destination. */
  originCityId?: number;
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  nights?: number;
  departureDate?: string;
  returnDate?: string;
  priceAmount?: number;
  priceCurrency?: string;
  /** Mixed-currency price's second part; null clears it. */
  priceAddOnAmount?: number | null;
  priceAddOnCurrency?: string | null;
  /** When given, the tour's price becomes the min→max range over these. */
  variants?: CreateTourVariantDto[];
}

export interface SetDeparturesAvailabilityDto {
  departureIds: number[];
  soldOut: boolean;
}

export interface SetVariantAvailabilityDto {
  soldOut: boolean;
}

/**
 * The destination as it should read for the active locale: the resolved
 * place's name when it resolved, else the source's own wording. Mirrors
 * `tourDestinationLabel` on the public side.
 */
export function tourDestinationLabel(
  tour: Pick<Tour, 'destinationCity' | 'destinationCountry' | 'destination'>,
  locale: string,
): string | undefined {
  const place = tour.destinationCity ?? tour.destinationCountry;
  if (place) {
    return locale === 'fa' ? (place.nameFa ?? place.nameEn) : place.nameEn;
  }
  return tour.destination;
}

/**
 * Full-replace: when `variants` is present, the tour's variants become
 * exactly this set (rows not included are deleted). Omit the key to leave
 * variants untouched; send `[]` to clear them.
 */
export interface UpdateTourDto {
  title?: string;
  destination?: string;
  destinationCityId?: number;
  origin?: string;
  /** Picked departure city; wins over `origin`, like the destination. */
  originCityId?: number;
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  nights?: number;
  priceAmount?: number;
  priceToAmount?: number;
  variants?: CreateTourVariantDto[];
}
