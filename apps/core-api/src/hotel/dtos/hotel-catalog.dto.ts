import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { HOTEL_SEARCH_LIMIT } from '../hotel.constants';
import { AdminHotelCity } from './hotel-admin.dto';

/**
 * The agency's hotel picker. With `q` it searches every city, listing
 * `cityId`'s hotels first; without `q` it lists that city's hotels.
 */
export class SearchHotelsQueryDto {
  @IsString()
  @MaxLength(120)
  @IsOptional()
  q?: string;

  /** The tour's destination: ranked first, never a filter when `q` is set. */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  cityId?: number;

  @IsInt()
  @Min(1)
  @Max(HOTEL_SEARCH_LIMIT)
  @Type(() => Number)
  @IsOptional()
  limit?: number;
}

/**
 * The same picker on the admin tour form. Searches what `agencyId` — the
 * tour's agency — may select; without it, approved hotels only.
 */
export class AdminSearchHotelsQueryDto extends SearchHotelsQueryDto {
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  agencyId?: number;
}

/** A hotel an agency could not find, proposed while entering a tour. */
export class ProposeHotelDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsInt()
  cityId: number;
}

/**
 * A hotel as an agency sees it. Deliberately without the catalog's review
 * machinery — who proposed it, admin corrections, source evidence — which is
 * not the agency's to read.
 */
export interface CatalogHotel {
  /** The Monno hotel ID. */
  id: number;
  /** `pending` only ever reaches the agency that proposed it. */
  status: 'approved' | 'pending';
  name: string;
  nameFa: string | null;
  nameEn: string | null;
  stars: number | null;
  city: AdminHotelCity;
}
