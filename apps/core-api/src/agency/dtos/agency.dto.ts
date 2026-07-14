import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
} from 'class-validator';
import { AgencyChannelType, AgencyStatus } from '../agency.constants';

export class CreateAgencyDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  licenseNumber?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  notes?: string;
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
