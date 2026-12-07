import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Length,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { TourPriceBasis } from 'src/tour/tour.constants';
import { AgencyChannelType, AgencyStatus } from '../agency.constants';
import { IsWebsiteUrl } from '../agency.website-url';
import { ManagedAccountDto } from 'src/managed-account/dtos/managed-account.dto';
import { emptyToUndefined } from './agency-me.dto';

/**
 * Staff-side creation. The identity rules match self-signup
 * (`UpsertMyAgencyDto`) so both doors accept the same agencies; `notes` is the
 * internal record only staff write.
 *
 * `owner` is optional because agencies with no members are normal (the crawler
 * wizard creates its test agencies this way); the dashboard's «افزودن آژانس»
 * form always sends one.
 */
export class CreateAgencyDto {
  @IsString()
  @Length(2, 120)
  name: string;

  @IsOptional()
  @emptyToUndefined
  @IsString()
  @Length(1, 60)
  licenseNumber?: string;

  @IsOptional()
  @emptyToUndefined
  @IsString()
  @IsPhoneNumber(null)
  phone?: string;

  @IsOptional()
  @emptyToUndefined
  @IsString()
  @Length(1, 2000)
  notes?: string;

  @IsOptional()
  @emptyToUndefined
  @IsWebsiteUrl()
  website?: string;

  /**
   * Whether the agency has agreed to us reading tours from `website`. Staff
   * typing an address is not that agreement (E4-8), so it is its own field and
   * defaults to off — the agency can still switch it on from its own panel.
   */
  @IsBoolean()
  @IsOptional()
  crawlConsent?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => ManagedAccountDto)
  owner?: ManagedAccountDto;
}

/**
 * Staff naming the agency's owner (detail page «تغییر مدیر»): an existing
 * account by id, or a person by phone or email, as at creation. The previous
 * owner is removed unless `keepPreviousOwner` is set.
 */
export class ChangeAgencyOwnerDto extends ManagedAccountDto {
  @IsBoolean()
  @IsOptional()
  keepPreviousOwner?: boolean;
}

export class UpdateAgencyDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsEnum(AgencyStatus)
  @IsOptional()
  status?: AgencyStatus;

  @IsString()
  @IsOptional()
  licenseNumber?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  // `ValidateIf`, not `IsOptional`: absent keeps the value, null is refused.
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(TourPriceBasis)
  defaultPriceBasis?: TourPriceBasis;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  instantCheckout?: boolean;
}

export class CreateAgencyChannelDto {
  @IsEnum(AgencyChannelType)
  type: AgencyChannelType;

  @IsString()
  address: string;

  /** Recording consent stamps `consentAt` server-side. */
  @IsBoolean()
  @IsOptional()
  optIn?: boolean;

  /** Link a website channel to its crawl target at creation time. */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  crawlTargetId?: number;
}

export class UpdateAgencyChannelDto {
  @IsString()
  @IsOptional()
  address?: string;

  @IsBoolean()
  @IsOptional()
  optIn?: boolean;

  /** Link a website channel to its crawl target. */
  @IsOptional()
  crawlTargetId?: number | null;
}
