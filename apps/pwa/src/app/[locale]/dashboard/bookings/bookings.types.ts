import type {
  TourOrderDeclineReason,
  TourOrderPath,
  TourOrderPayment,
  TourOrderStatus,
} from '@/components/booking/booking.constants';
import type {
  PartnerCommission,
  TourOrderPricing,
} from '@/components/booking/booking.types';

/** Mirrors core-api `AgencyTourOrderSummary`. */
export interface AgencyBookingSummary
  extends TourOrderPayment,
    TourOrderPricing {
  reference: string;
  status: TourOrderStatus;
  path: TourOrderPath;
  tour: { id: number | null; title: string | null; departureDate: string | null };
  /** The booked date's row; null on a tour without departure rows. */
  departureId: number | null;
  variantLabel: string | null;
  travelerName: string | null;
  travelerCount: number;
  heldSeats: number;
  amountMinor: number | null;
  currencyCode: string | null;
  paymentDeadline: string | null;
  createdAt: string;
  payoutAmountMinor: number | null;
  payoutTransferReference: string | null;
  paidOutAt: string | null;
}

export type BookingTransitionKind =
  | 'requested'
  | 'checkout_started'
  | 'confirmed'
  | 'declined'
  | 'canceled'
  | 'expired'
  | 'paid'
  | 'final_confirmed'
  | 'refund_requested'
  | 'refunded'
  | 'paid_out';

export interface AgencyBookingDetail extends AgencyBookingSummary {
  contactPhone: string;
  travelerNote: string | null;
  /** Prefill: per-person price × travelers, or null. */
  suggestedAmountMinor: number | null;
  /** Null when the departure has no entered capacity. */
  remainingSeats: number | null;
  declineReason: TourOrderDeclineReason | null;
  declineNote: string | null;
  cancellationPolicy: 'standard_package_v1';
  /** The attributed partner's rate snapshot; null without a partner. */
  commissionBasisPoints: number | null;
  /** What the partner earns on what the traveler paid; null without a partner. */
  commission: PartnerCommission | null;
  decidedBy: string | null;
  transitions: {
    kind: BookingTransitionKind;
    actor: string | null;
    reason: TourOrderDeclineReason | null;
    at: string;
  }[];
}

/**
 * Bookings by what the agency has to do with them (core-api
 * `AgencyTourOrderView`); every booking is in exactly one.
 */
export type BookingView = 'action' | 'awaiting_payment' | 'upcoming' | 'closed';

export const BOOKING_VIEWS: BookingView[] = [
  'action',
  'awaiting_payment',
  'upcoming',
  'closed',
];

export interface BookingListFilter {
  view: BookingView;
  tourId?: number;
  departureId?: number;
}

export interface AgencyBookingListResponse {
  items: AgencyBookingSummary[];
  total: number;
  /** Per view, within the same tour and date filter. */
  counts: Record<BookingView, number>;
  /** The tour and date the list is filtered to, as the API read them. */
  scope: {
    tour: { id: number; title: string | null };
    departure: { id: number; departureDate: string | null } | null;
  } | null;
}

export interface ConfirmBookingPayload {
  amountMinor: number;
  paymentDeadlineHours: number;
}

export interface DeclineBookingPayload {
  reason: TourOrderDeclineReason;
  note?: string;
}

/** Mirrors the API's bounds. */
export const BOOKING_DEADLINE_HOURS = { min: 2, max: 72, default: 24 } as const;
export const BOOKING_AMOUNT_MAX = 1_000_000_000_000;
export const BOOKING_DECLINE_NOTE_MAX = 500;
export const BOOKING_DECLINE_REASONS: TourOrderDeclineReason[] = [
  'no_seats',
  'price_changed',
  'other',
];
