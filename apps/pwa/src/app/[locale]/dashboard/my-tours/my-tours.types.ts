import { TourCapacity, TourFreshness } from '@/libs/format/format.tour';

export type { TourCapacity };

/**
 * The agency's own tours (E4-4). Mirrors `MyTour` on the server — the
 * agency-facing projection, which deliberately carries neither the extraction
 * internals (`raw`, `fingerprint`, destination resolution) nor any agency
 * field, since the reader *is* the agency.
 */

/** Where a row came from. `other` never occurs today — telegram/bot are parked. */
export type MyTourSource = 'website' | 'manual' | 'other';

/** Why a tour of the agency's own isn't on veravoy.com (tour-level reasons). */
export type TourListingBlocker = 'departed' | 'source-removed';

export type MyTourQualityIssue =
  | 'missing-date'
  | 'missing-price'
  | 'missing-image';

export type MyToursView =
  | 'active'
  | 'attention'
  | 'available'
  | 'filled'
  | 'closed';

export type MyToursSort = 'departure' | 'newest' | 'updated';

export type TourPriceBasis = 'per_person' | 'per_room' | 'total' | 'unknown';

export interface MyTourVariant {
  id: number;
  hotelName?: string;
  hotelStars?: number;
  roomBasis?: string;
  priceAmount?: number;
  priceCurrency: string;
  capacityStatus: TourCapacity;
  /** Set once a human has stated this option's capacity; the crawl then leaves it alone. */
  capacityConfirmedAt?: string;
}

/** One hotel option as the agency enters it — capacity has its own door. */
export interface MyTourVariantPayload {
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
  priceBasis: TourPriceBasis;

  capacityStatus: TourCapacity;
  capacityConfirmedAt?: string;
  /** The same freshness answer travelers get for this tour. */
  freshness: TourFreshness;

  variants: MyTourVariant[];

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

  updatedAt: string;
}

export interface MyToursResponse {
  /** `null` before the agency is registered — an ordinary setup state. */
  agencyStatus: 'pending' | 'active' | 'suspended' | null;
  items: MyTour[];
  total: number;
}

/** Fields an agency may set on a tour it enters by hand. */
export interface MyTourPayload {
  /** This tour's own page on the agency website; null removes a previous URL. */
  sourceUrl?: string | null;
  title?: string;
  destination?: string;
  destinationCityId?: number;
  origin?: string;
  flightType?: string;
  hotelName?: string;
  hotelStars?: number;
  nights?: number;
  departureDate?: string;
  returnDate?: string;
  priceAmount?: number;
  priceBasis?: TourPriceBasis;
  capacityStatus?: TourCapacity;
  /**
   * The complete set of hotel options. Present ⇒ they become exactly this;
   * unchanged rows keep their id and their capacity confirmation, because the
   * server merges on the hotel+room pair rather than rebuilding.
   */
  variants?: MyTourVariantPayload[];
}

export interface SetCapacityPayload {
  status: TourCapacity;
}

/**
 * The order the basis choices are offered in. Codes only — the wording is a
 * translated string and lives in the catalog, like every other label on this
 * screen (`my-tours.format.ts`).
 */
export const priceBasisValues: TourPriceBasis[] = [
  'per_person',
  'per_room',
  'total',
  'unknown',
];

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
