import type { HotelMatchReason } from '@/libs/hotels/hotels.types';
import {
  LocationCity,
  LocationCountry,
  LocationProvince,
} from '@/libs/locations/locations.types';
import type { HotelPinEvidence, NamadOfficial } from './hotels.namad.types';

/** Values an admin supplied or corrected; `location` is the pin pair. */
export type HotelAdminField =
  | 'name'
  | 'nameFa'
  | 'nameEn'
  | 'city'
  | 'address'
  | 'website'
  | 'stars'
  | 'location';

export const HOTEL_STARS = [1, 2, 3, 4, 5] as const;

/**
 * `pending` is an agency's proposal, selectable by that agency alone;
 * `linked` is a proposal an admin found to be an existing hotel.
 */
export type HotelStatus = 'approved' | 'pending' | 'linked';

export const HOTEL_STATUSES: HotelStatus[] = ['pending', 'approved', 'linked'];

export interface AdminHotelCity extends LocationCity {
  country: LocationCountry;
  province?: LocationProvince;
}

export interface AdminHotel {
  /** The Monno hotel ID. */
  id: number;
  status: HotelStatus;
  origin: 'manual' | 'agency' | 'namad';
  name: string;
  nameFa: string | null;
  nameEn: string | null;
  city: AdminHotelCity;
  address: string | null;
  website: string | null;
  stars: number | null;
  /** Null when the property has no pin of its own. */
  latitude: number | null;
  longitude: number | null;
  adminFields: HotelAdminField[];
  namadCode: string | null;
  pinEvidence: HotelPinEvidence | null;
  reviewState?: 'pending' | 'reviewed';
  /** The agency that proposed it, when an agency did. */
  proposedBy: { id: number; name: string } | null;
  /** The existing hotel a linked proposal turned out to be. */
  linkedTo: { id: number; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface HotelAlias {
  name: string;
  language: 'fa' | 'en';
}

export interface AdminHotelDetail extends AdminHotel {
  namadOfficial: NamadOfficial | null;
  /** Reviewed spellings; the hotel's own names are not repeated here. */
  aliases: HotelAlias[];
}

export interface AdminHotelFilters {
  q?: string;
  cityId?: number;
  status?: HotelStatus;
  source?: AdminHotel['origin'];
  reviewState?: AdminHotel['reviewState'];
  namadCode?: string;
  page?: number;
  limit?: number;
}

export interface AdminHotelsResponse {
  items: AdminHotel[];
  meta: { page: number; limit: number; total: number; pageCount: number };
}

export interface SaveHotelDto {
  name?: string;
  cityId?: number;
  nameFa?: string | null;
  nameEn?: string | null;
  address?: string | null;
  website?: string | null;
  stars?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  aliases?: HotelAlias[];
  /** Save although other hotels already use one of these names. */
  confirmDistinct?: boolean;
}

export type { HotelMatchReason } from '@/libs/hotels/hotels.types';

export const HOTEL_MATCH_REASONS: HotelMatchReason[] = [
  'not_found',
  'hotel_ambiguous',
  'pending_only',
  'city_unconfirmed',
  'city_ambiguous',
  'city_unknown',
  'hotel_vague',
  'hotel_missing',
];

export interface UnmatchedTourOption {
  variantId: number;
  reason: HotelMatchReason;
  /** The option's hotel text exactly as the agency's site printed it. */
  hotelText: string | null;
  roomBasis: string | null;
  sourceSeenAt: string;
  tour: {
    id: number;
    title: string | null;
    destination: string | null;
    destinationResolution: string;
    sourceUrl: string | null;
  };
  agency: { id: number; name: string };
  /** The tour's resolved destination city, when it has one. */
  city: AdminHotelCity | null;
}

export type HotelSuggestion = Pick<AdminHotel, 'id' | 'name' | 'address' | 'origin'>;

export interface UnmatchedHotelGroup extends UnmatchedTourOption {
  occurrences: number;
  canConfirm: boolean;
  suggestions: HotelSuggestion[];
  suggestionReason?: 'duplicate' | 'city_suffix' | 'shared_name';
  confirmedHotel?: HotelSuggestion;
}

export interface UnmatchedTourOptionsResponse {
  items: UnmatchedHotelGroup[];
  total: number;
  optionCount: number;
}
