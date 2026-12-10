/**
 * How a booking's toman amount relates to the price the agency listed
 * (docs/engine/tour-variants-and-pricing.md §Mixed-currency prices). Checkout,
 * the traveler's order and the agency's booking all carry it.
 */

/** The price the chosen option listed, in the agency's own currencies. */
export interface TourOrderListedPrice {
  amount: number;
  currency: string;
  /** The "+ 149,900,000 تومان" part of a mixed-currency price. */
  addOnAmount: number | null;
  addOnCurrency: string | null;
}

/** One foreign rate the toman amount was converted at. */
export interface TourOrderExchangeRate {
  currency: string;
  /** Toman for one unit of `currency`. */
  tomanRate: number;
  /** When the rate provider last updated it. */
  observedAt: string;
}

export interface TourOrderPricing {
  listedPrice: TourOrderListedPrice | null;
  /** Empty when the listed price is plain toman. */
  exchangeRates: TourOrderExchangeRate[];
}

/**
 * Where an attributed partner's commission on one order stands (core-api
 * `PartnerCommission`, docs/engine/partner-sales.md §Partner commission). The
 * server computes the amount; the client only formats it.
 */
export type PartnerCommissionState =
  | 'awaiting_price'
  | 'unpaid'
  | 'pending'
  | 'payable'
  | 'none';

export interface PartnerCommission {
  state: PartnerCommissionState;
  /** Null only while the agency has not priced the order. */
  amountMinor: number | null;
  currencyCode: string;
}
