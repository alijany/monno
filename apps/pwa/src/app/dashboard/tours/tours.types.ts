export type TourCapacityStatus = 'available' | 'filled' | 'unknown';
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

export interface Tour {
  id: number;
  agency: TourAgency;
  channel: TourChannel;
  externalId?: string;
  sourceUrl?: string;
  images?: string[];
  title?: string;
  destination?: string;
  origin?: string;
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  nights?: number;
  services?: string[];
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  priceAmount?: number;
  priceCurrency: string;
  priceBasis: string;
  capacityStatus: TourCapacityStatus;
  capacityConfirmedAt?: string;
  sourceSeenAt: string;
  sourceStatus: TourSourceStatus;
  fingerprint?: string;
  created_at: string;
  updated_at: string;
}

export interface ToursResponse {
  items: Tour[];
  total: number;
}

export interface AgenciesResponse {
  items: TourAgency[];
  total: number;
}

export interface CreateTourDto {
  agencyId: number;
  title?: string;
  destination?: string;
  origin?: string;
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  nights?: number;
  departureDate?: string;
  returnDate?: string;
  priceAmount?: number;
  capacityStatus?: TourCapacityStatus;
}

export interface SetCapacityDto {
  status: TourCapacityStatus;
}
