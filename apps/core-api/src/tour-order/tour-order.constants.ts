/**
 * A traveler's booking of one bookable tour (E10-7,
 * docs/engine/partner-sales.md §Bookings).
 *
 * Two paths share these states. `immediate` starts `awaiting_payment` with its
 * seats already held through the checkout deadline. `quote` starts
 * `requested`; the agency either `confirmed` it with the final toman total and
 * a payment deadline (holding counted seats until then) or `declined` it.
 * Unpaid orders end `canceled` by the traveler or `expired` at their deadline.
 * `paid` is reached only through verified payment. A paid immediate order then
 * waits for the agency's final confirmation (`finalConfirmedAt`); a decline or
 * a missed deadline moves it to `refund_pending`, and an admin's recorded
 * transfer to `refunded`.
 */
export enum TourOrderStatus {
  REQUESTED = 'requested',
  AWAITING_PAYMENT = 'awaiting_payment',
  CONFIRMED = 'confirmed',
  DECLINED = 'declined',
  CANCELED = 'canceled',
  EXPIRED = 'expired',
  PAID = 'paid',
  REFUND_PENDING = 'refund_pending',
  REFUNDED = 'refunded',
}

/**
 * The agency's bookings by what the agency has to do with them, not by status
 * (`TourOrderService.agencyViewWhere`). Every order is in exactly one view.
 */
export enum AgencyTourOrderView {
  /** `requested`, or `paid` still awaiting the agency's final decision. */
  ACTION = 'action',
  /** Quoted or checked out, not yet paid: the traveler's move. */
  AWAITING_PAYMENT = 'awaiting_payment',
  /** Final, departing today or later (or with no recorded date). */
  UPCOMING = 'upcoming',
  /** Ended without a trip, refunded, or departed. */
  CLOSED = 'closed',
}

export enum TourOrderPath {
  /** Final price and enough entered capacity: seats held, pay now. */
  IMMEDIATE = 'immediate',
  /** Unknown capacity, or a price that needs the agency: it quotes first. */
  QUOTE = 'quote',
}

export enum TourOrderDeclineReason {
  NO_SEATS = 'no_seats',
  PRICE_CHANGED = 'price_changed',
  OTHER = 'other',
}

/** Append-only history; `created_at` is the immutable time of each. */
export enum TourOrderTransitionKind {
  /** Quote path: the traveler asked. */
  REQUESTED = 'requested',
  /** Immediate path: seats held and checkout opened. */
  CHECKOUT_STARTED = 'checkout_started',
  CONFIRMED = 'confirmed',
  DECLINED = 'declined',
  CANCELED = 'canceled',
  EXPIRED = 'expired',
  /** The settlement handler applied a verified payment. */
  PAID = 'paid',
  /** Immediate path: the agency confirmed the paid booking. */
  FINAL_CONFIRMED = 'final_confirmed',
  /** Immediate path: declined after payment (with its reason) or timed out. */
  REFUND_REQUESTED = 'refund_requested',
  /** An admin recorded the manual refund transfer. */
  REFUNDED = 'refunded',
  PAID_OUT = 'paid_out',
}

/** Why a paid order is being refunded in full. */
export enum TourOrderRefundReason {
  AGENCY_DECLINED = 'agency_declined',
  AGENCY_TIMEOUT = 'agency_timeout',
}

/** The traveler may cancel only while nothing has been paid. */
export const TRAVELER_CANCELABLE_STATUSES = [
  TourOrderStatus.REQUESTED,
  TourOrderStatus.AWAITING_PAYMENT,
  TourOrderStatus.CONFIRMED,
];

/** Unpaid orders whose deadline ends them. */
export const EXPIRING_STATUSES = [
  TourOrderStatus.AWAITING_PAYMENT,
  TourOrderStatus.CONFIRMED,
];

export const TOUR_ORDER_TRAVELERS_MIN = 1;
export const TOUR_ORDER_TRAVELERS_MAX = 9;
export const TOUR_ORDER_NOTE_MAX = 1000;
export const TOUR_ORDER_DECLINE_NOTE_MAX = 500;
export const TOUR_ORDER_DEADLINE_HOURS_MIN = 2;
export const TOUR_ORDER_DEADLINE_HOURS_MAX = 72;
export const TOUR_ORDER_DEADLINE_HOURS_DEFAULT = 24;
/** A toman total; IRT has exponent 0, so minor units are whole toman. */
export const TOUR_ORDER_AMOUNT_MAX = 1_000_000_000_000;
export const TOUR_ORDER_CURRENCY = 'IRT';

/**
 * How long an immediate checkout holds its seats. Not a founder figure: long
 * enough to finish a bank page, short enough that an abandoned checkout does
 * not keep seats from other travelers for long.
 */
export const CHECKOUT_HOLD_MINUTES = 30;

/**
 * How long the agency has to confirm a paid immediate booking. Not a founder
 * figure: an engineering default until the booking terms set the live window
 * before launch. Shown to the traveler at checkout.
 */
export const FINAL_DECISION_HOURS = 24;

/** The payment-core purpose key for a tour order's payable. */
export const TOUR_ORDER_PAYABLE_PURPOSE = 'tour_order';

/**
 * Payment methods checkout offers, in order, filtered to those a registered
 * provider serves. Only the mock exists until brief 035, and it is absent in
 * production, so production checkout shows payment as unavailable.
 */
export const TOUR_ORDER_PAYMENT_METHODS = ['mock'];

export const TOUR_ORDER_TRANSFER_REFERENCE_MAX = 64;

/** `VV-` plus six characters with no 0/O, 1/I/L look-alikes. */
export const TOUR_ORDER_REFERENCE_PREFIX = 'VV-';
export const TOUR_ORDER_REFERENCE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const TOUR_ORDER_REFERENCE_LENGTH = 6;
export const TOUR_ORDER_REFERENCE_PATTERN = new RegExp(
  `^${TOUR_ORDER_REFERENCE_PREFIX}[${TOUR_ORDER_REFERENCE_ALPHABET}]{${TOUR_ORDER_REFERENCE_LENGTH}}$`,
);

export const TOUR_ORDER_PAGE_SIZE = 20;

/** Remaining seats: capacity less what orders hold, never below zero. */
export function remainingSeats(
  capacity: number | null | undefined,
  held: number,
): number | null {
  if (capacity == null) return null;
  return Math.max(0, capacity - held);
}
