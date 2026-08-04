import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TourCapacityStatus, TourPriceBasis } from '../tour.constants';

/**
 * Browse filters for the public B2C listing (E7-1). Deliberately narrow —
 * search, compare and ranking belong to the parked B2C index (E8), not here.
 */
export class PublicToursQueryDto {
  @IsString()
  @MaxLength(80)
  @IsOptional()
  destination?: string;

  @IsDateString()
  @IsOptional()
  departureFrom?: string;

  @IsDateString()
  @IsOptional()
  departureTo?: string;

  @IsInt()
  @Min(1)
  @Max(48)
  @Type(() => Number)
  @IsOptional()
  limit?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  offset?: number;
}

/**
 * The agency as a traveler sees it: who is selling, and how to reach them.
 * Contact is the whole point of the listing — we hand the lead to the agency.
 */
export interface PublicTourAgency {
  name: string;
  /** Primary CTA (founder decision 2026-08-04: phone first). */
  phone?: string;
  /** Secondary CTA — handle from the agency's `instagram` channel. */
  instagram?: string;
}

/** One hotel option (SKU) under a tour, as shown publicly. */
export interface PublicTourVariant {
  id: number;
  hotelName?: string;
  hotelStars?: number;
  roomBasis?: string;
  flightType?: string;
  priceAmount?: number;
  priceCurrency: string;
  priceBasis: TourPriceBasis;
  capacityStatus: TourCapacityStatus;
}

/**
 * The public projection of a tour — an explicit whitelist, never the entity
 * (docs/engine/e7-public-site.md §2).
 *
 * Never exposed: `raw` (untouched scraped payload), `fingerprint`,
 * `externalId`, `sourceUrl`, `sourceChannel`/`channel`, `sourceStatus`, and
 * the agency's `licenseNumber`, `notes`, `status` or internal id. Adding a
 * field here publishes it — that is the point of the type.
 */
export interface PublicTour {
  id: number;
  title?: string;
  destination?: string;
  origin?: string;
  nights?: number;
  /** Denormalized only when the tour has exactly one hotel option (M2.5). */
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  services?: string[];
  images?: string[];

  departureDate?: string;
  returnDate?: string;
  /** Source's own date text, kept for Jalali round-trip safety. */
  departureDateRaw?: string;
  returnDateRaw?: string;

  /** Starting price ("از قیمت"); null renders as an explicit unknown. */
  priceAmount?: number;
  /** Top of the range — absent when the tour has a single price. */
  priceToAmount?: number;
  priceCurrency: string;
  priceBasis: TourPriceBasis;

  capacityStatus: TourCapacityStatus;
  /** Powers the freshness stamp ("تایید شده‌ی ۲ ساعت پیش"). */
  capacityConfirmedAt?: string;

  variants: PublicTourVariant[];
  agency: PublicTourAgency;
}

export interface PublicToursResponse {
  items: PublicTour[];
  total: number;
}
