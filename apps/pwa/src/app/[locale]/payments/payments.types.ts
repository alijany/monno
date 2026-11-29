export type PaymentAttemptStatus =
  | 'created'
  | 'requires_action'
  | 'pending_confirmation'
  | 'succeeded'
  | 'failed'
  | 'canceled'
  | 'expired';

/** `GET /payment-attempts/:publicId`: the API's canonical state, never the URL's. */
export interface PaymentAttempt {
  publicId: string;
  status: PaymentAttemptStatus;
  method: string;
  redirectUrl?: string;
  failureCode?: string;
  payable: {
    publicId: string;
    status: 'open' | 'settled' | 'canceled' | 'expired';
    amountMinor: number;
    currencyCode: string;
    currencyExponent: number;
    description: string;
    returnPath: string;
  };
}

/** Statuses that can still change, so the page keeps polling. */
export const UNSETTLED_STATUSES: PaymentAttemptStatus[] = [
  'created',
  'requires_action',
  'pending_confirmation',
];
