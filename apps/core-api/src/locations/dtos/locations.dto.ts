import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CITY_SEARCH_DEFAULT_LIMIT,
  CITY_SEARCH_MAX_LIMIT,
} from '../locations.constants';

export class ListCountriesQueryDto {
  @IsString()
  @MaxLength(80)
  @IsOptional()
  q?: string;
}

export class ListProvincesQueryDto {
  @IsInt()
  @Type(() => Number)
  countryId: number;
}

export class SearchCitiesQueryDto {
  @IsString()
  @MaxLength(80)
  @IsOptional()
  q?: string;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  countryId?: number;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  provinceId?: number;

  @IsInt()
  @Min(1)
  @Max(CITY_SEARCH_MAX_LIMIT)
  @Type(() => Number)
  @IsOptional()
  limit?: number = CITY_SEARCH_DEFAULT_LIMIT;
}

/**
 * Public projections — explicit whitelists, never the entity (matches
 * `dtos/public-tour.dto.ts`'s convention). Both `nameEn`/`nameFa` are always
 * returned; the API stays locale-agnostic and the caller (the PWA's
 * `locations.api.ts`) picks the display string for the active URL locale.
 */
export interface LocationCountry {
  id: number;
  iso2: string;
  iso3?: string;
  nameEn: string;
  nameFa?: string;
}

export interface LocationProvince {
  id: number;
  countryId: number;
  nameEn: string;
  nameFa?: string;
}

export interface LocationCity {
  id: number;
  countryId: number;
  provinceId?: number;
  nameEn: string;
  nameFa?: string;
  latitude: number;
  longitude: number;
  population: number;
}
