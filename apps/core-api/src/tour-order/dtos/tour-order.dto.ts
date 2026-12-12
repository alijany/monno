import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PartnerOfferPolicy } from 'src/partner-offer/partner-offer.constants';
import type { PartnerCommission } from '../tour-order.commission';
import type { TourOrderExchangeRate } from '../tour-order.entity';
import {
  TOUR_ORDER_AMOUNT_MAX,
  TOUR_ORDER_DEADLINE_HOURS_MAX,
  TOUR_ORDER_DEADLINE_HOURS_MIN,
  TOUR_ORDER_DECLINE_NOTE_MAX,
  TOUR_ORDER_NOTE_MAX,
  TOUR_ORDER_PAGE_SIZE,
  TOUR_ORDER_TRAVELERS_MAX,
  TOUR_ORDER_TRANSFER_REFERENCE_MAX,
  TOUR_ORDER_TRAVELERS_MIN,
  AgencyTourOrderView,
  TourOrderDeclineReason,
  TourOrderPath,
  TourOrderRefundReason,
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

  /** Always required, also for the one row of a tour without a date. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departureId?: number;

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

  /** Always required, also for the one row of a tour without a date. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departureId?: number;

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

/** The agency's list: one view, optionally one tour or one of its dates. */
export class AgencyTourOrderListQueryDto {
  @IsOptional()
  @IsEnum(AgencyTourOrderView)
  view?: AgencyTourOrderView = AgencyTourOrderView.ACTION;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tourId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departureId?: number;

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

class TourOrderTransferReferenceDto {
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOUR_ORDER_TRANSFER_REFERENCE_MAX)
  transferReference: string;
}

export class RecordTourOrderRefundDto extends TourOrderTransferReferenceDto {}

/** Plain paging, for the admin queues and the partner's orders. */
export class TourOrderPageQueryDto {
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

export class TourOrderRefundListQueryDto extends TourOrderPageQueryDto {
  @IsOptional()
  @IsIn([TourOrderStatus.REFUND_PENDING, TourOrderStatus.REFUNDED])
  status?: TourOrderStatus.REFUND_PENDING | TourOrderStatus.REFUNDED;
}

export class RecordTourOrderPayoutDto extends TourOrderTransferReferenceDto {
  @Transform(({ value }) =>
    typeof value === 'string' && /^\d+$/.test(value.trim())
      ? Number(value)
      : value,
  )
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountMinor: number;
}

const payoutStatuses = ['due', 'paid_out'] as const;
type TourOrderPayoutStatus = (typeof payoutStatuses)[number];

export class TourOrderPayoutListQueryDto extends TourOrderPageQueryDto {
  @IsOptional()
  @IsIn(payoutStatuses)
  status?: TourOrderPayoutStatus;
}

// --- responses ---

/** Payment, final decision and refund facts, on both sides' order views. */
export interface TourOrderPayment {
  payablePublicId: string | null;
  payableStatus: 'open' | 'settled' | 'canceled' | 'expired' | null;
  paidAt: string | null;
  /** The booking is final: a paid quote, or the agency's confirm after payment. */
  finalConfirmedAt: string | null;
  /** Immediate path, paid: the agency must confirm before this. */
  finalDecisionDeadline: string | null;
  refundAmountMinor: number | null;
  refundReason: TourOrderRefundReason | null;
  refundRequestedAt: string | null;
  refundedAt: string | null;
  refundTransferReference: string | null;
}

/**
 * The price the chosen option (or single-priced tour) listed, on its own
 * basis and in the agency's own currencies
 * (docs/engine/tour-variants-and-pricing.md §Mixed-currency prices).
 */
export interface TourOrderListedPrice {
  amount: number;
  currency: string;
  /** The "+ 149,900,000 تومان" part of a mixed-currency price. */
  addOnAmount: number | null;
  addOnCurrency: string | null;
}

/** Listed price and the rates the toman amount was converted at. */
export interface TourOrderPricing {
  listedPrice: TourOrderListedPrice | null;
  /** Empty when the listed price is plain toman. */
  exchangeRates: TourOrderExchangeRate[];
}

export interface TourOrderPreview extends TourOrderPricing {
  path: TourOrderPath;
  /**
   * Immediate path only: the server-computed toman total for this party —
   * a foreign or mixed-currency price converted at `exchangeRates`.
   */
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
  /** The order's own snapshot of the booked date, not the tour's next one. */
  departureDate: string | null;
}

/** What the traveler sees of their own order. */
export interface TravelerTourOrder extends TourOrderPayment, TourOrderPricing {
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
  /** Methods checkout can start now; empty when payment is unavailable. */
  paymentMethods: string[];
  /** The agency's window to confirm a paid immediate booking, for checkout. */
  finalDecisionHours: number;
}

export interface TravelerTourOrderListResponse {
  items: TravelerTourOrder[];
  total: number;
}

export interface TourOrderPayout {
  payoutAmountMinor: number | null;
  payoutTransferReference: string | null;
  paidOutAt: string | null;
}

export interface TourOrderPayoutQueueItem extends TourOrderPayout {
  reference: string;
  status: TourOrderPayoutStatus;
  tour: TourOrderTour;
  agencyName: string;
  amountMinor: number | null;
  currencyCode: string;
  paidAt: string | null;
  finalConfirmedAt: string | null;
  commissionBasisPoints: number | null;
  commission: PartnerCommission | null;
  partnerName: string | null;
  paidOutBy: string | null;
}

export interface TourOrderPayoutListResponse {
  items: TourOrderPayoutQueueItem[];
  total: number;
  counts: Record<TourOrderPayoutStatus, number>;
}

export interface AgencyTourOrderSummary
  extends TourOrderPayment,
    TourOrderPayout,
    TourOrderPricing {
  reference: string;
  status: TourOrderStatus;
  path: TourOrderPath;
  tour: TourOrderTour;
  /** The booked date's row; null once that row is gone. */
  departureId: number | null;
  variantLabel: string | null;
  /** The account's name; the agency reads it on every row to know who it is. */
  travelerName: string | null;
  travelerCount: number;
  heldSeats: number;
  amountMinor: number | null;
  currencyCode: string | null;
  paymentDeadline: string | null;
  createdAt: string;
}

export interface AgencyTourOrderDetail extends AgencyTourOrderSummary {
  contactPhone: string;
  travelerNote: string | null;
  /**
   * Prefill for the confirm form: per-person price × travelers in toman — a
   * foreign or mixed-currency price at today's rates — else null.
   */
  suggestedAmountMinor: number | null;
  /** Null when the departure has no entered capacity. */
  remainingSeats: number | null;
  declineReason: TourOrderDeclineReason | null;
  declineNote: string | null;
  cancellationPolicy: PartnerOfferPolicy;
  /** The attributed partner's rate snapshot; null without a partner. */
  commissionBasisPoints: number | null;
  commission: PartnerCommission | null;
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
  /** Per view, within the same tour and date filter. */
  counts: Record<AgencyTourOrderView, number>;
  /** The filter as the agency named it, so the page can say what it shows. */
  scope: {
    tour: { id: number; title: string | null };
    /** `departureDate` is null on a tour that announces no date. */
    departure: { id: number; departureDate: string | null } | null;
  } | null;
}

/** One row of the admin's manual refund queue. */
export interface TourOrderRefundQueueItem {
  reference: string;
  status: TourOrderStatus;
  tour: TourOrderTour;
  agencyName: string;
  travelerName: string | null;
  /** Support calls the traveler here for the destination account. */
  contactPhone: string;
  amountMinor: number;
  currencyCode: string;
  settlementId: string | null;
  paidAt: string | null;
  refundReason: TourOrderRefundReason | null;
  declineReason: TourOrderDeclineReason | null;
  declineNote: string | null;
  refundRequestedAt: string | null;
  refundedAt: string | null;
  refundTransferReference: string | null;
  refundedBy: string | null;
}

export interface TourOrderRefundListResponse {
  items: TourOrderRefundQueueItem[];
  total: number;
  counts: { refund_pending: number; refunded: number };
}

/**
 * One order attributed to the calling partner (E10-9). Nothing identifies the
 * traveler: no name, phone, email or note.
 */
export interface PartnerTourOrder {
  reference: string;
  tour: { id: number | null; title: string | null };
  createdAt: string;
  departureDate: string | null;
  travelerCount: number;
  status: TourOrderStatus;
  commissionBasisPoints: number;
  commission: PartnerCommission;
}

export interface PartnerTourOrderListResponse {
  items: PartnerTourOrder[];
  total: number;
  /** Sums over all of the partner's orders, not just this page. */
  totals: {
    pending: number;
    payable: number;
    currencyCode: PartnerCommission['currencyCode'];
  };
}
