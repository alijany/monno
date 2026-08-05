import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { AgencyStatus } from '../agency.constants';
import { AgencyEntity } from '../agency.entity';

/** Iranian landline/mobile as the agency's public contact number. */
const CONTACT_PHONE = /^0\d{9,10}$/;

export class UpsertMyAgencyDto {
  @IsString()
  @Length(2, 120, { message: 'نام آژانس باید بین ۲ تا ۱۲۰ نویسه باشد.' })
  name: string;

  @IsOptional()
  @IsString()
  @Matches(CONTACT_PHONE, {
    message: 'شماره تماس باید با ۰ شروع شود و ۱۰ یا ۱۱ رقم باشد.',
  })
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  licenseNumber?: string;
}

/**
 * What the owning agency may see about itself. Deliberately *not* the entity:
 * `notes` is our internal record about them (E7's whitelist rule applied to the
 * panel — docs/engine/e7-public-site.md §2).
 */
export interface MyAgencyResponse {
  id: number;
  name: string;
  status: AgencyStatus;
  phone?: string;
  licenseNumber?: string;
  /** Instagram handle recorded on connect, shown on the agency's public tour cards. */
  instagramHandle?: string;
  createdAt: Date;
}

export function toMyAgencyResponse(
  agency: AgencyEntity,
  instagramHandle?: string,
): MyAgencyResponse {
  return {
    id: agency.id,
    name: agency.name,
    status: agency.status,
    phone: agency.phone,
    licenseNumber: agency.licenseNumber,
    instagramHandle,
    createdAt: agency.created_at,
  };
}
