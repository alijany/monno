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
  | 'paid';

export const TOUR_ORDER_STATUSES: TourOrderStatus[] = [
  'requested',
  'awaiting_payment',
  'confirmed',
  'paid',
  'declined',
  'canceled',
  'expired',
];

export type TourOrderPath = 'immediate' | 'quote';

export type TourOrderDeclineReason = 'no_seats' | 'price_changed' | 'other';

/** Waiting on someone, ready to pay, done, or ended. */
export const tourOrderTone: Record<TourOrderStatus, string> = {
  requested: 'bg-amber-50 text-amber-700 ring-amber-100',
  awaiting_payment: 'bg-sky-50 text-sky-700 ring-sky-100',
  confirmed: 'bg-sky-50 text-sky-700 ring-sky-100',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  declined: 'bg-rose-50 text-rose-700 ring-rose-100',
  canceled: 'bg-slate-50 text-slate-600 ring-slate-200',
  expired: 'bg-slate-50 text-slate-600 ring-slate-200',
};
