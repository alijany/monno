import {
  LocationCity,
  LocationCountry,
  LocationProvince,
} from '@/libs/locations/locations.types';

export type HotelMatchReason =
  | 'hotel_missing'
  | 'hotel_vague'
  | 'city_unknown'
  | 'city_ambiguous'
  | 'city_unconfirmed'
  | 'not_found'
  | 'pending_only'
  | 'hotel_ambiguous';

/**
 * A hotel from the shared catalog, as a tour form selects it. `pending` is an
 * agency's own proposal: selectable on that agency's tours until an admin
 * shares it with everyone.
 */
export interface CatalogHotel {
  id: number;
  status: 'approved' | 'pending';
  name: string;
  nameFa: string | null;
  nameEn: string | null;
  stars: number | null;
  city: LocationCity & {
    country: LocationCountry;
    province?: LocationProvince;
  };
}

/**
 * Whose selection a hotel picker makes. An agency picks for itself and may
 * propose a missing hotel; an admin picks for the tour's agency — what that
 * agency may select — and adds missing hotels on the Hotels page instead.
 */
export type HotelPickerScope =
  | { kind: 'agency' }
  | { kind: 'admin'; agencyId?: number };
