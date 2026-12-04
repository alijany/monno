import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  LocationCity,
  LocationCountry,
  LocationProvince,
} from 'src/locations/dtos/locations.dto';
import {
  HOTEL_STARS_MAX,
  HOTEL_STARS_MIN,
  HotelAdminField,
  HotelOrigin,
  HotelStatus,
} from '../hotel.constants';
import type {
  HotelPinEvidence,
  NamadOfficial,
} from '../namad/namad-import.schema';

const trim = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

/** A cleared optional field is an explicit null, not an empty string. */
const blankToNull = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value,
);

/** Omitted is allowed; null is not, because the column requires a value. */
const whenSent = ValidateIf((_object, value) => value !== undefined);

/** Validated only when a value is given; null clears the field. */
const whenGiven = ValidateIf(
  (_object, value) => value !== undefined && value !== null,
);

export class ListAdminHotelsQueryDto {
  @IsString()
  @MaxLength(120)
  @IsOptional()
  q?: string;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  cityId?: number;

  @IsEnum(HotelStatus)
  @IsOptional()
  status?: HotelStatus;

  @IsEnum(HotelOrigin)
  @IsOptional()
  source?: HotelOrigin;

  @IsIn(['pending', 'reviewed'])
  @IsOptional()
  reviewState?: 'pending' | 'reviewed';

  @trim
  @IsString()
  @MaxLength(64)
  @IsOptional()
  namadCode?: string;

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

export class HotelDuplicatesQueryDto {
  /** Every name and alias the form would save; one `names` per value. */
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value : [value],
  )
  @IsArray()
  @ArrayMaxSize(60)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  names: string[];

  /** The hotel being edited, which is never its own duplicate. */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  excludeId?: number;
}

export class HotelAliasDto {
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsIn(['fa', 'en'])
  language: 'fa' | 'en';
}

class HotelOptionalFieldsDto {
  @blankToNull
  @whenGiven
  @IsString()
  @MaxLength(200)
  nameFa?: string | null;

  @blankToNull
  @whenGiven
  @IsString()
  @MaxLength(200)
  nameEn?: string | null;

  @blankToNull
  @whenGiven
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @blankToNull
  @whenGiven
  @IsString()
  @MaxLength(300)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  website?: string | null;

  @whenGiven
  @IsInt()
  @Min(HOTEL_STARS_MIN)
  @Max(HOTEL_STARS_MAX)
  stars?: number | null;

  /** Set together with `longitude`; null clears the pin. */
  @whenGiven
  @IsNumber()
  @IsLatitude()
  latitude?: number | null;

  @whenGiven
  @IsNumber()
  @IsLongitude()
  longitude?: number | null;

  /** The complete set of reviewed spellings; omit to leave them as is. */
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => HotelAliasDto)
  @IsOptional()
  aliases?: HotelAliasDto[];

  /**
   * Save although other hotels share one of these names: the admin has seen
   * them and says this is a different property.
   */
  @IsBoolean()
  @IsOptional()
  confirmDistinct?: boolean;
}

export class CreateHotelDto extends HotelOptionalFieldsDto {
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsInt()
  cityId: number;
}

/** Only the fields sent change, and each one sent is recorded as an admin correction. */
export class UpdateHotelDto extends HotelOptionalFieldsDto {
  @whenSent
  @trim
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @whenSent
  @IsInt()
  cityId?: number;
}

/** The existing hotel a pending proposal turned out to be. */
export class LinkHotelDto {
  @IsInt()
  survivorId: number;
}

/** The hotel's city, with the names its country and province are shown by. */
export interface AdminHotelCity extends LocationCity {
  country: LocationCountry;
  province?: LocationProvince;
}

export interface AdminHotel {
  /** The Monno hotel ID. */
  id: number;
  status: HotelStatus;
  origin: HotelOrigin;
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
  /** Set once a proposal is linked to the hotel it duplicates. */
  linkedTo: { id: number; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminHotelDetail extends AdminHotel {
  namadOfficial: NamadOfficial | null;
  /** Reviewed spellings only: the ones the form can remove. */
  aliases: HotelAliasDto[];
}
