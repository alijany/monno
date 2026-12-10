import { partnerEarnings } from 'src/partner-offer/partner-offer.constants';
import { startOfToday } from 'src/tour/tour.visibility';
import { TOUR_ORDER_CURRENCY, TourOrderStatus } from './tour-order.constants';
import type { TourOrderEntity } from './tour-order.entity';

/**
 * Where a partner's commission on one attributed order stands
 * (docs/engine/partner-sales.md §Partner commission).
 */
export type PartnerCommissionState =
  /** A quote the agency has not priced yet. */
  | 'awaiting_price'
  /** Priced, not paid: the amount is what payment would earn. */
  | 'unpaid'
  /** Paid, the tour has not run (or the agency has not confirmed it). */
  | 'pending'
  /** Paid, confirmed and run. */
  | 'payable'
  /** Ended without a sale: canceled, expired, declined or refunded. */
  | 'none';

export interface PartnerCommission {
  state: PartnerCommissionState;
  /** Null only while the agency has not priced the order. */
  amountMinor: number | null;
  currencyCode: typeof TOUR_ORDER_CURRENCY;
}

type CommissionOrder = Pick<
  TourOrderEntity,
  | 'partner'
  | 'status'
  | 'amountMinor'
  | 'commissionBasisPoints'
  | 'refundAmountMinor'
  | 'departureDate'
  | 'returnDate'
  | 'finalConfirmedAt'
>;

/**
 * The order's commission, derived on read from its own snapshots: the rate
 * taken at creation applied to what the traveler pays for the tour
 * (`amountMinor`, less any refund), floored once per order. Nothing stores the
 * result, so a refund can never leave a stale figure behind. Null for an order
 * no partner introduced.
 *
 * A tour "has run" once its return date, else its departure date, is before
 * `today` — the boundary that makes a departure "today or later" elsewhere.
 * An order with neither date stays pending.
 */
export function partnerCommission(
  order: CommissionOrder,
  today: Date = startOfToday(),
): PartnerCommission | null {
  const basisPoints = order.commissionBasisPoints;
  if (!order.partner || basisPoints == null) return null;
  const commission = (
    state: PartnerCommissionState,
    amountMinor: number | null,
  ): PartnerCommission => ({
    state,
    amountMinor,
    currencyCode: TOUR_ORDER_CURRENCY,
  });

  switch (order.status) {
    case TourOrderStatus.REQUESTED:
      return commission('awaiting_price', null);
    case TourOrderStatus.CONFIRMED:
    case TourOrderStatus.AWAITING_PAYMENT:
      return order.amountMinor == null
        ? commission('awaiting_price', null)
        : commission('unpaid', partnerEarnings(order.amountMinor, basisPoints));
    case TourOrderStatus.PAID: {
      const base = Math.max(
        (order.amountMinor ?? 0) - (order.refundAmountMinor ?? 0),
        0,
      );
      const end = order.returnDate ?? order.departureDate;
      const hasRun = !!end && end < today;
      return commission(
        order.finalConfirmedAt && hasRun ? 'payable' : 'pending',
        partnerEarnings(base, basisPoints),
      );
    }
    default:
      // canceled, expired, declined, refund_pending, refunded
      return commission('none', 0);
  }
}
