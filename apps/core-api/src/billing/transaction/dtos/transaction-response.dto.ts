import { TransactionStatus, TransactionType } from '../transaction.constants';
import { OrderStatus } from 'src/billing/order/order.constants';

export class TransactionResponseDto {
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
  completedAt?: Date;
  created_at: Date;
  updated_at: Date;
  // Order details
  orderStatus?: OrderStatus;
  orderAmount?: number;
  // Subscription plan info (if applicable)
  subscriptionPlanName?: string;
  subscriptionPlanTier?: string;
  // Wallet transaction info (if applicable)
  isWalletTopUp?: boolean;
}
