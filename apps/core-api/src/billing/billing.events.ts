export enum BillingEventTypes {
  PAYMENT_SUCCESSFUL = 'billing.payment.successful',
  PAYMENT_FAILED = 'billing.payment.failed',
}

export interface PaymentSuccessfulEvent {
  orderId: number;
  transactionId: number;
  customerId: number;
  amount: number;
  productType: string;
  productMetadata?: Record<string, any>;
}

export interface PaymentFailedEvent {
  orderId: number;
  transactionId: number;
  customerId?: number;
  productType?: string;
}
