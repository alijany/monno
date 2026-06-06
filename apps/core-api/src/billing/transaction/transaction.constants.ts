export enum TransactionType {
  PAYMENT = 'payment',
  REFUND = 'refund',
  ADJUST = 'adjust', // For administrative adjustments
  FEE = 'fee', // For service fees
  BONUS = 'bonus', // For promotional credits
}

export enum TransactionStatus {
  PENDING = 'pending',
  SUCCESSFUL = 'successful',
  FAILED = 'failed',
  PROCESSING = 'processing',
  CANCELED = 'canceled',
}
