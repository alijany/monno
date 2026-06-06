import { OrderEntity } from 'src/billing/order/order.entity';
import { UserEntity } from 'src/user/user.entity';
import { TransactionStatus, TransactionType } from '../transaction.constants';

export class CreateTransactionDto {
  user: UserEntity;

  order?: OrderEntity;

  amount: number;

  type: TransactionType;

  status: TransactionStatus;

  gatewayName?: string;

  gatewayTransactionId?: string;

  gatewayRefId?: string;

  description?: string;

  metaData?: Record<string, any>;

  cardNumber?: string;

  cardHolderName?: string;
}
