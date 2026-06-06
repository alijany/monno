import {
  Collection,
  Entity,
  Enum,
  ManyToOne,
  OneToMany,
  Property,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import { OrderStatus } from './order.constanst';
import { TransactionEntity } from '../transaction/transaction.entity';
import { DiscountCodeEntity } from 'src/discount/entities/discount-code.entity';

export enum ProductType {
  SUBSCRIPTION = 'subscription',
  WALLET_TOPUP = 'wallet_topup',
}

@Entity()
export class OrderEntity extends BaseEntity {
  @ManyToOne(() => UserEntity, { nullable: false, fieldName: 'user_id' })
  customer: UserEntity;

  @Property({ type: 'decimal', precision: 12, scale: 2, unsigned: true })
  amount: number;

  @Enum(() => ProductType)
  productType: ProductType;

  /**
   * ID of the product being purchased (e.g. Plan ID)
   */
  @Property({ nullable: true })
  productId?: string;

  /**
   * Snapshot of product details at time of purchase
   */
  @Property({ type: 'json', nullable: true })
  productMetadata?: Record<string, any>;

  /**
   * Original amount before any discount (optional, only set when discount applied)
   */
  @Property({
    type: 'decimal',
    precision: 12,
    scale: 2,
    unsigned: true,
    nullable: true,
  })
  originalAmount?: number;

  /**
   * Discount amount applied to this order (optional)
   */
  @Property({
    type: 'decimal',
    precision: 12,
    scale: 2,
    unsigned: true,
    nullable: true,
  })
  discountAmount?: number;

  @Enum({
    items: () => OrderStatus,
    default: OrderStatus.PENDING,
  })
  status: OrderStatus;

  @OneToMany(() => TransactionEntity, (transaction) => transaction.order)
  transactions = new Collection<TransactionEntity>(this);

  /**
   * Optional relation to discount code - set when a discount is applied to this order
   */
  @ManyToOne(() => DiscountCodeEntity, {
    nullable: true,
    fieldName: 'discount_code_id',
  })
  discountCode?: DiscountCodeEntity;
}
