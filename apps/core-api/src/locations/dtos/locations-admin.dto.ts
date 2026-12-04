import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsTimeZone,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  LocationImportCounts,
  LocationImportRunEntity,
} from '../location-import-run.entity';
import {
  CityOverridableField,
  LocationImportFailure,
  LocationImportStage,
  LocationImportStatus,
  LocationImportTrigger,
  SEARCH_PRIORITY_MAX,
  SEARCH_PRIORITY_MIN,
} from '../locations.constants';
import { LocationCountry, LocationProvince } from './locations.dto';

const MAX_INT = 2_147_483_647;

const trim = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

/** A cleared optional field is an explicit null, not an empty string. */
const blankToNull = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value,
);

/** Omitted is allowed; null is not, because the column requires a value. */
const whenSent = ValidateIf((_object, value) => value !== undefined);

export class ListAdminCitiesQueryDto {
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
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  page?: number;

  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  @IsOptional()
  limit?: number;
}

export class CityAliasDto {
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsIn(['fa', 'en'])
  language: 'fa' | 'en';
}

class CityOptionalFieldsDto {
  @blankToNull
  @IsString()
  @MaxLength(200)
  @IsOptional()
  nameFa?: string | null;

  @IsInt()
  @IsOptional()
  provinceId?: number | null;

  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  @IsOptional()
  population?: number | null;

  @blankToNull
  @IsTimeZone()
  @IsOptional()
  timezone?: string | null;

  /** Rank in the destination box's suggestions; never an import override. */
  @whenSent
  @IsInt()
  @Min(SEARCH_PRIORITY_MIN)
  @Max(SEARCH_PRIORITY_MAX)
  searchPriority?: number;

  /** The complete set of operator-added spellings; omit to leave them as is. */
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CityAliasDto)
  @IsOptional()
  aliases?: CityAliasDto[];
}

export class CreateCityDto extends CityOptionalFieldsDto {
  @IsInt()
  countryId: number;

  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  nameEn: string;

  @IsNumber()
  @IsLatitude()
  latitude: number;

  @IsNumber()
  @IsLongitude()
  longitude: number;
}

/**
 * Only the fields sent are changed, and on an imported city each one sent
 * becomes an override — so a client must send what the administrator edited,
 * not the whole form.
 */
export class UpdateCityDto extends CityOptionalFieldsDto {
  @whenSent
  @IsInt()
  countryId?: number;

  @whenSent
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  nameEn?: string;

  @whenSent
  @IsNumber()
  @IsLatitude()
  latitude?: number;

  @whenSent
  @IsNumber()
  @IsLongitude()
  longitude?: number;
}

/** A country's only editable field. */
export class UpdateCountryDto {
  @IsInt()
  @Min(SEARCH_PRIORITY_MIN)
  @Max(SEARCH_PRIORITY_MAX)
  searchPriority: number;
}

export class StartLocationImportDto {
  /** ISO2; omit to import every country. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{2}$/)
  @IsOptional()
  countryIso2?: string;
}

export interface AdminCity {
  id: number;
  source: 'geonames' | 'manual';
  nameEn: string;
  nameFa?: string;
  country: LocationCountry;
  province?: LocationProvince;
  latitude: number;
  longitude: number;
  population: number;
  timezone?: string;
  /** Fields later imports leave alone; always empty for a manual city. */
  overriddenFields: CityOverridableField[];
  searchPriority: number;
}

export interface AdminCountry extends LocationCountry {
  searchPriority: number;
  /** Tours the public listing shows for this country, its cities included. */
  liveTours: number;
}

export interface AdminCityDetail extends AdminCity {
  /** Operator-added spellings only: the ones this form can remove. */
  aliases: CityAliasDto[];
}

export interface LocationImportRun {
  id: number;
  trigger: LocationImportTrigger;
  requestedBy?: string;
  countryIso2?: string;
  status: LocationImportStatus;
  stage?: LocationImportStage;
  counts: LocationImportCounts;
  failure?: LocationImportFailure;
  createdAt: Date;
  startedAt?: Date;
  finishedAt?: Date;
}

export function toLocationImportRun(
  run: LocationImportRunEntity,
): LocationImportRun {
  const { requestedBy } = run;
  return {
    id: run.id,
    trigger: run.trigger,
    requestedBy:
      requestedBy?.name ??
      requestedBy?.email ??
      requestedBy?.phone ??
      undefined,
    countryIso2: run.countryIso2 ?? undefined,
    status: run.status,
    stage: run.stage ?? undefined,
    counts: run.counts,
    failure: run.failure ?? undefined,
    createdAt: run.created_at,
    startedAt: run.startedAt ?? undefined,
    finishedAt: run.finishedAt ?? undefined,
  };
}

/** The place a report row's searches picked most; `removed` once it is gone. */
export interface SearchReportPlace {
  kind: 'city' | 'country';
  id: number;
  nameEn?: string;
  nameFa?: string;
  removed: boolean;
}

export interface SearchReportQuery {
  query: string;
  searches: number;
  picked: number;
  topPick: SearchReportPlace | null;
  /** 1-based; null when nothing was picked. */
  averagePosition: number | null;
}

/** `GET /locations/admin/searches`: the last `days` days of destination searches. */
export interface SearchReport {
  days: number;
  totals: { searches: number; picked: number; typed: number; cleared: number };
  topQueries: SearchReportQuery[];
  emptyQueries: { query: string; searches: number }[];
}
