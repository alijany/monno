import { TourCapacity } from '@/libs/format/format.tour';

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

/** Codes on the server, Persian wording here — the panel-wide split. */
export const sourceMeta: Record<MyTourSource, { label: string; hint: string }> =
  {
    website: {
      label: 'از وب‌سایت شما',
      hint: 'این تور از وب‌سایت شما خوانده شده و در هر خوانش دوباره از روی سایت به‌روز می‌شود. برای اصلاح مشخصات آن، سایت خود را به‌روز کنید.',
    },
    manual: {
      label: 'ثبت دستی',
      hint: 'این تور را خودتان ثبت کرده‌اید و هر زمان می‌توانید ویرایشش کنید.',
    },
    other: {
      label: 'کانال دیگر',
      hint: 'این تور از کانال دیگری وارد شده است.',
    },
  };

/**
 * Why a tour isn't visible to travelers. Only tour-level reasons live here — a
 * not-yet-active agency is one fact about the whole account and is stated once
 * at the top of the page, not repeated on every card.
 */
export const listingBlockerLabels: Record<TourListingBlocker, string> = {
  departed: 'تاریخ حرکت گذشته است',
  'source-removed': 'دیگر روی وب‌سایت شما پیدا نشد',
};

export const priceBasisOptions: { value: TourPriceBasis; label: string }[] = [
  { value: 'per_person', label: 'به ازای هر نفر' },
  { value: 'per_room', label: 'به ازای هر اتاق' },
  { value: 'total', label: 'قیمت کل' },
  { value: 'unknown', label: 'مشخص نیست' },
];

// --- photos (E4-4) ---------------------------------------------------------

/**
 * Mirrors `tour.constants.ts`. The server owns these rules; repeating them here
 * only spares a round trip for a file that was never going to be accepted, so
 * the wording must match what the server would have said.
 */
export const TOUR_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const TOUR_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const TOUR_IMAGE_MAX_COUNT = 6;

/** Why a picked file can't be uploaded, in the agency's words. `undefined` = fine. */
export function tourImageProblem(file: File, alreadyHave: number): string | undefined {
  if (alreadyHave >= TOUR_IMAGE_MAX_COUNT) {
    return `برای هر تور حداکثر ${TOUR_IMAGE_MAX_COUNT} تصویر می‌توانید ثبت کنید.`;
  }
  if (!TOUR_IMAGE_TYPES.includes(file.type)) {
    return 'فقط تصویر JPG، PNG یا WebP قابل ثبت است.';
  }
  if (file.size > TOUR_IMAGE_MAX_BYTES) {
    return 'حجم تصویر باید کمتر از ۵ مگابایت باشد.';
  }
  return undefined;
}

/**
 * The tour's headline. Falls back through what the agency would recognise it
 * by, and never invents one — a row with nothing to show says so.
 */
export function tourHeadline(tour: MyTour): string {
  return tour.title?.trim() || tour.destination?.trim() || 'تور بدون عنوان';
}

/**
 * `<input type="date">` speaks Gregorian `YYYY-MM-DD` whatever the page locale
 * is, so an ISO instant is cut to that here rather than formatted for reading.
 */
export function toDateInputValue(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
