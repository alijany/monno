import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CONVERTIBLE_CURRENCIES } from 'src/exchange-rate/exchange-rate.constants';
import {
  TourCapacityStatus,
  TourLocationResolution,
  TourPriceBasis,
  TourSourceStatus,
} from '../tour.constants';

/** One sellable variant (hotel option) for manual entry (M2.5, E1-6). */
export class TourVariantDto {
  /**
   * The catalog hotel this option offers, checked against what the tour's
   * agency may select (an approved hotel or its own proposal). Absent means
   * an option without a catalog hotel, exactly as on the agency form.
   */
  @IsInt()
  @IsOptional()
  hotelId?: number;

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

  /**
   * Mixed-currency price: a second amount paid together with the main one,
   * in its own currency ("990 USD + 149,900,000 IRT";
   * docs/engine/tour-variants-and-pricing.md §9). Null clears it.
   */
  @IsNumber()
  @Min(1)
  @IsOptional()
  priceAddOnAmount?: number | null;

  @IsIn(CONVERTIBLE_CURRENCIES)
  @IsOptional()
  priceAddOnCurrency?: string | null;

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

  /**
   * Explicit structured destination from the picker. When present it wins over
   * {@link destination} — an operator choosing a city from a list is a stated
   * fact, so it is stored as-is rather than round-tripped through text
   * resolution (docs/engine/tour-destination-resolution.md §6).
   */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  destinationCityId?: number;

  @IsString()
  @IsOptional()
  origin?: string;

  /** Picked departure city; wins over {@link origin}, like the destination. */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  originCityId?: number;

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

  /**
   * Mixed-currency price: a second amount paid together with the main one,
   * in its own currency ("990 USD + 149,900,000 IRT";
   * docs/engine/tour-variants-and-pricing.md §9). Null clears it.
   */
  @IsNumber()
  @Min(1)
  @IsOptional()
  priceAddOnAmount?: number | null;

  @IsIn(CONVERTIBLE_CURRENCIES)
  @IsOptional()
  priceAddOnCurrency?: string | null;

  @IsEnum(TourPriceBasis)
  @IsOptional()
  priceBasis?: TourPriceBasis;

  @IsEnum(TourCapacityStatus)
  @IsOptional()
  capacityStatus?: TourCapacityStatus;

  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(255)
  @IsOptional()
  sourceUrl?: string | null;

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

  /** Structured filters; coexist with the free-text `destination` ILIKE. */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  destinationCityId?: number;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  destinationCountryId?: number;

  @IsEnum(TourLocationResolution)
  @IsOptional()
  destinationResolution?: TourLocationResolution;

  /**
   * The review queue: tours whose destination text couldn't be turned into a
   * place (ambiguous or unmatched). These are the ones a human has to look at
   * — see docs/engine/tour-destination-resolution.md §3.
   */
  // `@Type(() => Boolean)` would turn the string "false" into `true`; parse it
  // explicitly, same as notification.get.dto.ts does.
  @Transform(({ value }) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const lower = value.toLowerCase();
      if (lower === 'true' || lower === '1') return true;
      if (lower === 'false' || lower === '0') return false;
    }
    return value;
  })
  @IsBoolean()
  @IsOptional()
  needsDestinationReview?: boolean;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  limit?: number;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  offset?: number;
}
