import { Entity, Enum, ManyToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { TransactionStatus, TransactionType } from './transaction.constants';
import { OrderEntity } from 'src/billing/order/order.entity';

@Entity()
export class TransactionEntity extends BaseEntity {
  @ManyToOne(() => OrderEntity, { nullable: true })
  order?: OrderEntity;

  @Property({ type: 'decimal' })
  amount: number;

  @Enum(() => TransactionType)
  type: TransactionType;

  @Enum(() => TransactionStatus)
  status: TransactionStatus;

  @Property({ nullable: true })
  gatewayName?: string;

  @Property({ nullable: true })
  gatewayTransactionId?: string;

  @Property({ nullable: true })
  gatewayRefId?: string;

  @Property({ nullable: true })
  description?: string;

  @Property({ type: 'json', nullable: true })
  metaData?: Record<string, any>;

  @Property({ nullable: true })
  cardNumber?: string;

  @Property({ nullable: true })
  cardHolderName?: string;

  @Property({ nullable: true })
  responseCode?: string;

  @Property({ nullable: true })
  responseMessage?: string;

  @Property({ nullable: true })
  completedAt?: Date;
}
