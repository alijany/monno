import type { TourFreshness } from '@/libs/format/format.tour';

/**
 * The agency's own tour as the lead reference reads it — the same scoped
 * projection as «تورهای من» (`GET /tours/me[/:id]`), declared here because
 * this domain is its first read-only consumer (engine §2026-10 manual tour
 * reference). Only the fields the reference shows.
 */

export type TourPriceBasis = 'per_person' | 'per_room' | 'total' | 'unknown';
export type TourCapacityStatus = 'available' | 'filled' | 'unknown';
export type TourSourcePresence = 'seen' | 'missing_once' | 'removed';

export interface ReferenceTourOption {
  id: number;
  hotelName?: string;
  hotelStars?: number;
  roomBasis?: string;
  /** The option's own stated flight; absent means none stated for it. */
  flightType?: string;
  priceAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price: the "+ 149,900,000 تومان" part, in its own currency. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceBasis: TourPriceBasis;
  capacityStatus: TourCapacityStatus;
  capacityConfirmedAt?: string;
}

export interface ReferenceTour {
  id: number;
  source: 'website' | 'manual' | 'other';
  sourceUrl?: string;
  title?: string;
  destination?: string;
  origin?: string;
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  nights?: number;
  services?: string[];
  images: string[];
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  priceAmount?: number;
  priceToAmount?: number;
  priceCurrency: string;
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceToAddOnAmount?: number;
  priceBasis: TourPriceBasis;
  capacityStatus: TourCapacityStatus;
  capacityConfirmedAt?: string;
  freshness: TourFreshness;
  variants: ReferenceTourOption[];
  listedPublicly: boolean;
  sourcePresence?: TourSourcePresence;
  updatedAt: string;
}

export interface ReferenceTourList {
  items: ReferenceTour[];
  total: number;
}

export type ReferenceTourView = 'active' | 'closed';
export const REFERENCE_TOUR_VIEWS: ReferenceTourView[] = ['active', 'closed'];

export type ReferenceCapacityFilter = 'all' | TourCapacityStatus;
export const REFERENCE_CAPACITY_FILTERS: ReferenceCapacityFilter[] = [
  'all',
  'available',
  'filled',
  'unknown',
];

export const REFERENCE_PAGE_SIZE = 10;

/**
 * Where the reference is: searching, or reading one tour. Held by the parent
 * so closing and reopening returns to the same place for the same lead, and so
 * a lead or agency change discards it.
 */
export interface TourReferenceState {
  q: string;
  view: ReferenceTourView;
  capacity: ReferenceCapacityFilter;
  page: number;
  tourId: number | null;
}

export const INITIAL_TOUR_REFERENCE: TourReferenceState = {
  q: '',
  view: 'active',
  capacity: 'all',
  page: 0,
  tourId: null,
};

/** Capacity tones from the shared semantic set (`DESIGN_LANGUAGE.md`). */
export const CAPACITY_TONES: Record<TourCapacityStatus, string> = {
  available: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
  filled: 'bg-red-50 text-red-700 ring-1 ring-red-100',
  unknown: 'bg-slate-50 text-slate-600 ring-1 ring-slate-200',
};
