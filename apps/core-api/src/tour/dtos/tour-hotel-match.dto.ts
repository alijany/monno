import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TourHotelMatch, UNMATCHED_HOTEL_REASONS } from '../tour.constants';

/** The operator's list of crawled options the catalog could not link. */
export class ListHotelMatchesQueryDto {
  /** One reason; every unmatched reason when absent. */
  @IsIn(UNMATCHED_HOTEL_REASONS)
  @IsOptional()
  reason?: TourHotelMatch;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  agencyId?: number;

  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  @IsOptional()
  limit?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  offset?: number;
}

export class ConfirmCrawledHotelDto {
  @IsInt()
  @Min(1)
  hotelId: number;

  @IsInt()
  @Min(1)
  cityId: number;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  hotelText: string;
}

export class ListHotelMatchGroupsQueryDto extends ListHotelMatchesQueryDto {
  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  tourId?: number;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  variantId?: number;
}
