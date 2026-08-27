import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { UserEntity } from 'src/user/user.entity';
import {
  AgencyInquiryKind,
  AgencyInquiryLocale,
  AgencyInquiryStatus,
  PUBLIC_AGENCY_INQUIRY_KINDS,
} from '../agency-inquiry.constants';
import { AgencyInquiryEntity } from '../agency-inquiry.entity';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateAgencyInquiryDto {
  @IsIn(PUBLIC_AGENCY_INQUIRY_KINDS)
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
  @IsPhoneNumber(null)
  phone: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @Length(3, 1000)
  message?: string;

  @IsIn(Object.values(AgencyInquiryLocale))
  locale: AgencyInquiryLocale;
}

/**
 * What a signed-in member supplies. Deliberately carries no `kind`,
 * `agencyName` or `contactName`: those are identity, and the caller has already
 * proven it — the handler derives them from the session. `phone` stays a field
 * because it is the number they are *choosing* for the callback, not a claim
 * about who they are.
 */
export class CreateSupportInquiryDto {
  /** Required, unlike a demo request: a support row with no message says nothing. */
  @Transform(trim)
  @IsString()
  @Length(3, 1000)
  message: string;

  @Transform(trim)
  @IsString()
  @IsPhoneNumber(null)
  phone: string;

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
