import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { UserEntity } from 'src/user/user.entity';
import {
  AgencyInquiryKind,
  AgencyInquiryLocale,
  AgencyInquiryStatus,
} from '../agency-inquiry.constants';
import { AgencyInquiryEntity } from '../agency-inquiry.entity';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateAgencyInquiryDto {
  @IsIn(Object.values(AgencyInquiryKind))
  kind: AgencyInquiryKind;

  @Transform(trim)
  @IsString()
  @Length(2, 120)
  agencyName: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  contactName: string;

  @Transform(trim)
  @IsString()
  @Matches(/^09\d{9}$/)
  phone: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @Length(3, 1000)
  message?: string;

  @IsIn(Object.values(AgencyInquiryLocale))
  locale: AgencyInquiryLocale;
}

export class UpdateAgencyInquiryDto {
  @IsIn(Object.values(AgencyInquiryStatus))
  status: AgencyInquiryStatus;

  /** Empty clears the working note; omission preserves it. */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  adminNote?: string;
}

export interface AgencyInquiryItem {
  id: number;
  kind: AgencyInquiryKind;
  status: AgencyInquiryStatus;
  agencyName: string;
  contactName: string;
  phone: string;
  message?: string;
  locale: AgencyInquiryLocale;
  adminNote?: string;
  createdAt: Date;
  updatedAt: Date;
  statusChangedAt?: Date;
  statusChangedBy?: string;
}

export function toAgencyInquiryItem(
  inquiry: AgencyInquiryEntity,
): AgencyInquiryItem {
  return {
    id: inquiry.id,
    kind: inquiry.kind,
    status: inquiry.status,
    agencyName: inquiry.agencyName,
    contactName: inquiry.contactName,
    phone: inquiry.phone,
    message: inquiry.message,
    locale: inquiry.locale,
    adminNote: inquiry.adminNote,
    createdAt: inquiry.created_at,
    updatedAt: inquiry.updated_at,
    statusChangedAt: inquiry.statusChangedAt,
    statusChangedBy: operatorName(inquiry.statusChangedBy),
  };
}

function operatorName(user?: UserEntity) {
  return user ? user.name ?? user.phone : undefined;
}
