import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsPhoneNumber,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  SUPPORTED_LOCALES,
  type AppLocale,
} from 'src/libs/i18n/i18n.constants';
import {
  TRAVELER_REQUEST_MESSAGE_MAX,
  TRAVELER_REQUEST_NAME_MAX,
  TRAVELER_REQUEST_NOTE_MAX,
  TravelerRequestRejectReason,
  TravelerRequestStatus,
  TravelerRequestTransitionKind,
} from '../traveler-request.constants';

const clean = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').trim() : value;

/**
 * What a traveler submits. Deliberately nothing about the agency, owner,
 * price or capacity: the server resolves all of that from the tour in the
 * path, so a crafted payload cannot redirect or enrich a request. Unknown
 * properties are stripped by the form pipes' whitelist.
 */
export class CreateTravelerRequestDto {
  /** Client-generated; repeating it with the same payload returns the same receipt. */
  @IsUUID()
  requestKey: string;

  @Transform(clean)
  @IsString()
  @IsPhoneNumber(null)
  phone: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(TRAVELER_REQUEST_NAME_MAX)
  name?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(TRAVELER_REQUEST_MESSAGE_MAX)
  message?: string;

  /** Explicit consent to share the entered details with this tour's agency. */
  @IsBoolean()
  @Equals(true)
  consent: true;

  @IsIn(SUPPORTED_LOCALES)
  locale: AppLocale;
}

export class RejectTravelerRequestDto {
  @IsEnum(TravelerRequestRejectReason)
  reason: TravelerRequestRejectReason;

  /** Empty clears the note; omission keeps it. */
  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(TRAVELER_REQUEST_NOTE_MAX)
  note?: string;
}

export class TravelerRequestListQueryDto {
  @IsOptional()
  @IsEnum(TravelerRequestStatus)
  status?: TravelerRequestStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  offset?: number;
}

// --- responses ---

/** All the public side ever learns: an opaque receipt, a time, who received it. */
export interface TravelerRequestReceipt {
  receipt: string;
  submittedAt: Date;
  agencyName: string;
}

export interface TravelerRequestTour {
  id: number | null;
  title: string | null;
  /** Whether the tour is still on the public site right now. */
  publiclyListed: boolean;
}

export interface TravelerRequestSummary {
  id: number;
  status: TravelerRequestStatus;
  contactName: string | null;
  phone: string;
  /** The first line or so of the message, for the list row. */
  messagePreview: string | null;
  tour: TravelerRequestTour;
  submittedAt: Date;
  decidedAt: Date | null;
  rejectReason: TravelerRequestRejectReason | null;
  leadId: number | null;
}

export interface TravelerRequestTransitionItem {
  kind: TravelerRequestTransitionKind;
  actor: string | null;
  reason: TravelerRequestRejectReason | null;
  at: Date;
}

export interface TravelerRequestDetail extends TravelerRequestSummary {
  message: string | null;
  locale: AppLocale;
  consentAt: Date;
  rejectNote: string | null;
  decidedBy: string | null;
  transitions: TravelerRequestTransitionItem[];
}

export interface TravelerRequestListResponse {
  items: TravelerRequestSummary[];
  total: number;
  /** Current counts per status, for the view tabs. */
  counts: Record<TravelerRequestStatus, number>;
}
