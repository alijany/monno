
export enum TransactionStatus {
  PENDING = 'pending',
  SUCCESSFUL = 'successful',
  FAILED = 'failed',
  PROCESSING = 'processing',
  CANCELED = 'canceled',
}

export enum TransactionType {
  PAYMENT = 'payment',
  REFUND = 'refund',
  ADJUST = 'adjust', // For administrative adjustments
  FEE = 'fee', // For service fees
  BONUS = 'bonus', // For promotional credits
}

export enum OrderStatus {
  PENDING = 'pending',
  PAID = 'paid',
  FAILED = 'failed',
  CANCELED = 'canceled',
  EXPIRED = 'expired',
}

export interface Transaction {
  id: number;
  orderId?: number;
  amount: number;
  type: TransactionType;
  status: TransactionStatus;
  gatewayName?: string;
  gatewayTransactionId?: string;
  gatewayRefId?: string;
  description?: string;
  cardNumber?: string;
  cardHolderName?: string;
  responseCode?: string;
  responseMessage?: string;
  completedAt?: string;
  created_at: string;
  updated_at: string;
  // Order details
  orderStatus?: OrderStatus;
  orderAmount?: number;
  // Subscription plan info (if applicable)
  subscriptionPlanName?: string;
  subscriptionPlanTier?: string;
  // Wallet transaction info (if applicable)
  isWalletTopUp?: boolean;
}

export type GetTransactionsResponse = {
  items: Transaction[];
  meta: {
    total: number;
    page: number;
    limit: number;
    pageCount: number;
  };
};

export interface TransactionFilterDto {
  page?: number;
  limit?: number;
  organizationId?: number | null;
  type?: TransactionType;
  status?: TransactionStatus;
  fromDate?: string;
  toDate?: string;
  search?: string;
  sortBy?: 'created_at' | 'amount' | 'status';
  sortOrder?: 'ASC' | 'DESC';
}

export const transactionStatusMap: Record<TransactionStatus, string> = {
  [TransactionStatus.PENDING]: 'در انتظار',
  [TransactionStatus.SUCCESSFUL]: 'موفق',
  [TransactionStatus.FAILED]: 'ناموفق',
  [TransactionStatus.PROCESSING]: 'در حال پردازش',
  [TransactionStatus.CANCELED]: 'لغو شده'
};

export const transactionStatusColorMap: Record<TransactionStatus, string> = {
  [TransactionStatus.PENDING]: 'bg-amber-500',
  [TransactionStatus.SUCCESSFUL]: 'bg-green-500',
  [TransactionStatus.FAILED]: 'bg-red-500',
  [TransactionStatus.PROCESSING]: 'bg-blue-500',
  [TransactionStatus.CANCELED]: 'bg-gray-500'
};

export const transactionTypeMap: Record<TransactionType, string> = {
  [TransactionType.PAYMENT]: 'پرداخت',
  [TransactionType.REFUND]: 'بازگشت وجه',
  [TransactionType.ADJUST]: 'تعدیل',
  [TransactionType.FEE]: 'کارمزد',
  [TransactionType.BONUS]: 'پاداش'
};

export const transactionTypeIconMap: Record<TransactionType, string> = {
  [TransactionType.PAYMENT]: '💳',
  [TransactionType.REFUND]: '↩️',
  [TransactionType.ADJUST]: '⚙️',
  [TransactionType.FEE]: '💰',
  [TransactionType.BONUS]: '🎁'
};

export const orderStatusMap: Record<OrderStatus, string> = {
  [OrderStatus.PENDING]: 'در انتظار',
  [OrderStatus.PAID]: 'پرداخت شده',
  [OrderStatus.FAILED]: 'ناموفق',
  [OrderStatus.CANCELED]: 'لغو شده',
  [OrderStatus.EXPIRED]: 'منقضی شده'
};


// Jibit callback parameters
export interface JibitCallbackParams {
  status: 'success' | 'failure' | 'error';
  code?: string;
  reason?: string;
}
