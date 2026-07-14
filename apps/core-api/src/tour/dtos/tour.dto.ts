import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  TourCapacityStatus,
  TourPriceBasis,
  TourSourceStatus,
} from '../tour.constants';

/** One sellable variant (hotel option) for manual entry (M2.5, E1-6). */
export class TourVariantDto {
  @IsString()
  @IsOptional()
  hotelName?: string;

  @IsInt()
  @IsOptional()
  hotelStars?: number;

  @IsString()
  @IsOptional()
  roomBasis?: string;

  @IsString()
  @IsOptional()
  flightType?: string;

  @IsNumber()
  @IsOptional()
  priceAmount?: number;

  @IsString()
  @IsOptional()
  priceCurrency?: string;

  @IsEnum(TourPriceBasis)
  @IsOptional()
  priceBasis?: TourPriceBasis;

  @IsEnum(TourCapacityStatus)
  @IsOptional()
  capacityStatus?: TourCapacityStatus;
}

class TourFieldsDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  destination?: string;

  @IsString()
  @IsOptional()
  origin?: string;

  @IsString()
  @IsOptional()
  hotelName?: string;

  @IsInt()
  @IsOptional()
  hotelStars?: number;

  @IsString()
  @IsOptional()
  flightType?: string;

  @IsInt()
  @IsOptional()
  nights?: number;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  services?: string[];

  @IsDateString()
  @IsOptional()
  departureDate?: string;

  @IsDateString()
  @IsOptional()
  returnDate?: string;

  @IsString()
  @IsOptional()
  departureDateRaw?: string;

  @IsString()
  @IsOptional()
  returnDateRaw?: string;

  @IsNumber()
  @IsOptional()
  priceAmount?: number;

  @IsNumber()
  @IsOptional()
  priceToAmount?: number;

  @IsString()
  @IsOptional()
  priceCurrency?: string;

  @IsEnum(TourPriceBasis)
  @IsOptional()
  priceBasis?: TourPriceBasis;

  @IsEnum(TourCapacityStatus)
  @IsOptional()
  capacityStatus?: TourCapacityStatus;

  @IsString()
  @IsOptional()
  sourceUrl?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  images?: string[];
}

/** Manual entry from the panel (E1-6 groundwork). */
export class CreateTourDto extends TourFieldsDto {
  @IsInt()
  @Type(() => Number)
  agencyId: number;

  /** Optional hotel options — operators transcribing a post see them often. */
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TourVariantDto)
  @IsOptional()
  variants?: TourVariantDto[];
}

export class UpdateTourDto extends TourFieldsDto {
  /**
   * Full-replace: when present, the tour's variants become exactly this set
   * (existing rows not included are deleted). Omit the key entirely to leave
   * variants untouched; send `[]` to clear them.
   */
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TourVariantDto)
  @IsOptional()
  variants?: TourVariantDto[];
}

/** The one-step "این تور پر شد / تمدید شد" action (E1-4 groundwork). */
export class SetTourCapacityDto {
  @IsEnum(TourCapacityStatus)
  status: TourCapacityStatus;
}

export class ListToursQueryDto {
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  agencyId?: number;

  @IsEnum(TourCapacityStatus)
  @IsOptional()
  capacityStatus?: TourCapacityStatus;

  @IsEnum(TourSourceStatus)
  @IsOptional()
  sourceStatus?: TourSourceStatus;

  @IsString()
  @IsOptional()
  destination?: string;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  limit?: number;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  offset?: number;
}
