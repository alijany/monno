/**
 * A traveler's booking of one bookable tour (E10-7,
 * docs/engine/partner-sales.md §Bookings).
 *
 * Two paths share these states. `immediate` starts `awaiting_payment` with its
 * seats already held through the checkout deadline. `quote` starts
 * `requested`; the agency either `confirmed` it with the final toman total and
 * a payment deadline (holding counted seats until then) or `declined` it.
 * Unpaid orders end `canceled` by the traveler or `expired` at their deadline.
 * `paid` is reached only through verified payment (brief 034).
 */
export enum TourOrderStatus {
  REQUESTED = 'requested',
  AWAITING_PAYMENT = 'awaiting_payment',
  CONFIRMED = 'confirmed',
  DECLINED = 'declined',
  CANCELED = 'canceled',
  EXPIRED = 'expired',
  PAID = 'paid',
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
