/**
 * Order states as the API names them (core-api `TourOrderStatus`), shared by
 * the traveler's orders and the agency's bookings so a status reads the same
 * on both sides. Labels live under `booking.status`.
 */
export type TourOrderStatus =
  | 'requested'
  | 'awaiting_payment'
  | 'confirmed'
  | 'declined'
  | 'canceled'
  | 'expired'
  | 'paid'
  | 'refund_pending'
  | 'refunded';

export const TOUR_ORDER_STATUSES: TourOrderStatus[] = [
  'requested',
  'awaiting_payment',
  'confirmed',
  'paid',
  'refund_pending',
  'refunded',
  'declined',
  'canceled',
  'expired',
];

export type TourOrderPath = 'immediate' | 'quote';

export type TourOrderDeclineReason = 'no_seats' | 'price_changed' | 'other';

/** Why a paid booking is refunded in full (core-api `TourOrderRefundReason`). */
export type TourOrderRefundReason = 'agency_declined' | 'agency_timeout';

export type TourOrderPayableStatus = 'open' | 'settled' | 'canceled' | 'expired';

/**
 * Payment, final decision and refund facts (core-api `TourOrderPayment`),
 * carried by both the traveler's order and the agency's booking.
 */
export interface TourOrderPayment {
  payablePublicId: string | null;
  payableStatus: TourOrderPayableStatus | null;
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

/** Waiting on someone, ready to pay, done, or ended. */
export const tourOrderTone: Record<TourOrderStatus, string> = {
  requested: 'bg-amber-50 text-amber-700 ring-amber-100',
  awaiting_payment: 'bg-sky-50 text-sky-700 ring-sky-100',
  confirmed: 'bg-sky-50 text-sky-700 ring-sky-100',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  refund_pending: 'bg-amber-50 text-amber-700 ring-amber-100',
  refunded: 'bg-slate-50 text-slate-600 ring-slate-200',
  declined: 'bg-rose-50 text-rose-700 ring-rose-100',
  canceled: 'bg-slate-50 text-slate-600 ring-slate-200',
  expired: 'bg-slate-50 text-slate-600 ring-slate-200',
};
