import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  registerDecorator,
  ValidateIf,
  ValidateNested,
  ValidationArguments,
} from 'class-validator';
import { AppLocale, SUPPORTED_LOCALES } from 'src/libs/i18n/i18n.constants';
import {
  CITY_SEARCH_DEFAULT_LIMIT,
  CITY_SEARCH_MAX_LIMIT,
  LOCATION_SEARCH_QUERY_MAX,
  LOCATION_SEARCH_RESULTS_MAX,
  LocationSearchOutcome,
  PLACE_SEARCH_DEFAULT_LIMIT,
  PLACE_SEARCH_MAX_LIMIT,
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

export class SearchPlacesQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  q: string;

  @IsInt()
  @Min(1)
  @Max(PLACE_SEARCH_MAX_LIMIT)
  @Type(() => Number)
  @IsOptional()
  limit?: number = PLACE_SEARCH_DEFAULT_LIMIT;
}

/** One suggestion as the destination box showed it. */
export class PlaceSearchResultDto {
  @IsIn(['city', 'country'])
  kind: 'city' | 'country';

  @IsInt()
  @Min(1)
  id: number;
}

/** A position inside the sibling array property `arrayProperty`. */
function IsIndexInto(arrayProperty: string) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isIndexInto',
      target: object.constructor,
      propertyName,
      constraints: [arrayProperty],
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const list = (args.object as Record<string, unknown>)[arrayProperty];
          return (
            Number.isInteger(value) &&
            Array.isArray(list) &&
            (value as number) < list.length
          );
        },
      },
    });
  };
}

/**
 * How one destination-box search session ended (docs/engine/locations.md
 * §Search insights). Carries nothing about who searched; ids are not checked
 * against the catalogue.
 */
export class RecordPlaceSearchDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(LOCATION_SEARCH_QUERY_MAX)
  query: string;

  @IsArray()
  @ArrayMaxSize(LOCATION_SEARCH_RESULTS_MAX)
  @ValidateNested({ each: true })
  @Type(() => PlaceSearchResultDto)
  results: PlaceSearchResultDto[];

  @IsEnum(LocationSearchOutcome)
  outcome: LocationSearchOutcome;

  /** Required on `picked` only; ignored otherwise. */
  @ValidateIf(
    (dto: RecordPlaceSearchDto) => dto.outcome === LocationSearchOutcome.PICKED,
  )
  @IsInt()
  @Min(0)
  @IsIndexInto('results')
  pickedIndex?: number;

  @IsIn([...SUPPORTED_LOCALES])
  locale: AppLocale;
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

/** A related place's names, for context beside a city ("Abadan · Khuzestan, Iran"). */
export interface LocationName {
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
  /**
   * Present where the endpoint loaded them — the city search does — so two
   * same-named cities can be told apart without a second request.
   */
  province?: LocationName;
  country?: LocationName;
}

/** A destination suggestion: a country or a city, never a province. */
export interface LocationPlace {
  kind: 'city' | 'country';
  id: number;
  nameEn: string;
  nameFa?: string;
}
