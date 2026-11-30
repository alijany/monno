import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PartnerOfferPolicy } from 'src/partner-offer/partner-offer.constants';
import {
  TOUR_ORDER_AMOUNT_MAX,
  TOUR_ORDER_DEADLINE_HOURS_MAX,
  TOUR_ORDER_DEADLINE_HOURS_MIN,
  TOUR_ORDER_DECLINE_NOTE_MAX,
  TOUR_ORDER_NOTE_MAX,
  TOUR_ORDER_PAGE_SIZE,
  TOUR_ORDER_TRAVELERS_MAX,
  TOUR_ORDER_TRAVELERS_MIN,
  TourOrderDeclineReason,
  TourOrderPath,
  TourOrderStatus,
  TourOrderTransitionKind,
} from '../tour-order.constants';

const clean = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').trim() : value;

/**
 * What a signed-in traveler submits. No price, agency, phone or partner: the
 * server resolves all of them from the tour, the account and the attribution
 * cookie, so a crafted payload cannot set what it pays or who is credited.
 */
export class CreateTourOrderDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tourId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  variantId?: number;

  @Type(() => Number)
  @IsInt()
  @Min(TOUR_ORDER_TRAVELERS_MIN)
  @Max(TOUR_ORDER_TRAVELERS_MAX)
  travelerCount: number;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(TOUR_ORDER_NOTE_MAX)
  travelerNote?: string;

  /** Client-generated; repeating it with the same choice returns the same order. */
  @IsUUID()
  requestKey: string;

  /** The cancellation policy shown in the form, accepted explicitly. */
  @IsBoolean()
  @Equals(true)
  acceptPolicy: true;
}

/** What the booking form asks before submit; never creates anything. */
export class TourOrderPreviewQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tourId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  variantId?: number;

  @Type(() => Number)
  @IsInt()
  @Min(TOUR_ORDER_TRAVELERS_MIN)
  @Max(TOUR_ORDER_TRAVELERS_MAX)
  travelerCount: number;
}

export class ConfirmTourOrderDto {
  /** The final toman total for the whole order. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(TOUR_ORDER_AMOUNT_MAX)
  amountMinor: number;

  @Type(() => Number)
  @IsInt()
  @Min(TOUR_ORDER_DEADLINE_HOURS_MIN)
  @Max(TOUR_ORDER_DEADLINE_HOURS_MAX)
  paymentDeadlineHours: number;
}

export class DeclineTourOrderDto {
  @IsEnum(TourOrderDeclineReason)
  reason: TourOrderDeclineReason;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(TOUR_ORDER_DECLINE_NOTE_MAX)
  note?: string;
}

export class TourOrderListQueryDto {
  @IsOptional()
  @IsEnum(TourOrderStatus)
  status?: TourOrderStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = TOUR_ORDER_PAGE_SIZE;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// --- responses ---

export interface TourOrderPreview {
  path: TourOrderPath;
  /** Immediate path only: the server-computed total for this party. */
  amountMinor: number | null;
  currencyCode: string | null;
  /** Null when the agency has not entered a capacity. */
  remainingSeats: number | null;
  /** False when entered capacity cannot seat this party. */
  seatsSufficient: boolean;
  checkoutHoldMinutes: number;
  cancellationPolicy: PartnerOfferPolicy;
  agencyName: string;
}

export interface TourOrderTour {
  id: number | null;
  title: string | null;
  departureDate: string | null;
}

/** What the traveler sees of their own order. */
export interface TravelerTourOrder {
  reference: string;
  status: TourOrderStatus;
  path: TourOrderPath;
  tour: TourOrderTour;
  variantLabel: string | null;
  agencyName: string;
  travelerCount: number;
  travelerNote: string | null;
  amountMinor: number | null;
  currencyCode: string | null;
  paymentDeadline: string | null;
  declineReason: TourOrderDeclineReason | null;
  declineNote: string | null;
  cancellationPolicy: PartnerOfferPolicy;
  canCancel: boolean;
  createdAt: string;
  confirmedAt: string | null;
  declinedAt: string | null;
  canceledAt: string | null;
  expiredAt: string | null;
}

export interface TravelerTourOrderListResponse {
  items: TravelerTourOrder[];
  total: number;
}

export interface AgencyTourOrderSummary {
  reference: string;
  status: TourOrderStatus;
  path: TourOrderPath;
  tour: TourOrderTour;
  variantLabel: string | null;
  travelerCount: number;
  heldSeats: number;
  amountMinor: number | null;
  currencyCode: string | null;
  paymentDeadline: string | null;
  createdAt: string;
}

export interface AgencyTourOrderDetail extends AgencyTourOrderSummary {
  travelerName: string | null;
  contactPhone: string;
  travelerNote: string | null;
  /** Prefill for the confirm form: per-person price × travelers, else null. */
  suggestedAmountMinor: number | null;
  /** Null when the departure has no entered capacity. */
  remainingSeats: number | null;
  declineReason: TourOrderDeclineReason | null;
  declineNote: string | null;
  cancellationPolicy: PartnerOfferPolicy;
  decidedBy: string | null;
  transitions: {
    kind: TourOrderTransitionKind;
    actor: string | null;
    reason: TourOrderDeclineReason | null;
    at: string;
  }[];
}

export interface AgencyTourOrderListResponse {
  items: AgencyTourOrderSummary[];
  total: number;
  counts: Record<TourOrderStatus, number>;
}
