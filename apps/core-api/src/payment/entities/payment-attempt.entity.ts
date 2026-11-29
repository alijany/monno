import {
  BigIntType,
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import {
  PaymentAttemptStatus,
  PaymentReviewReason,
} from '../payment.constants';
import { PayableEntity } from './payable.entity';

/**
 * One try at collecting a payable through one method and provider. Every
 * retry is a new attempt; the idempotency key makes a repeated initiation
 * request return the same one.
 *
 * Its `publicId` is also the client reference sent to the provider, so the
 * reconciler can inquire by it when initiation failed after the provider
 * created a purchase but before its reference was stored here.
 */
@Entity()
@Unique({ properties: ['payable', 'idempotencyKey'] })
@Unique({
  properties: ['provider', 'providerAccountKey', 'providerPaymentReference'],
})
export class PaymentAttemptEntity extends BaseEntity {
  @Property({ type: 'uuid' })
  @Unique()
  publicId: string;

  @ManyToOne(() => PayableEntity)
  @Index()
  payable: PayableEntity;

  @Property({ length: 32 })
  method: string;

  /** Stable provider key, not a TypeScript enum, so adding an adapter needs no migration. */
  @Property({ length: 32 })
  provider: string;

  /** The merchant account the attempt was made against. */
  @Property({ length: 64 })
  providerAccountKey: string;

  @Enum({ items: () => PaymentAttemptStatus })
  @Index()
  status: PaymentAttemptStatus = PaymentAttemptStatus.CREATED;

  /** Copied from the payable when the attempt is created; never from the client. */
  @Property({ type: new BigIntType('number') })
  amountMinor: number;

  @Property({ length: 3 })
  currencyCode: string;

  @Property({ type: 'uuid' })
  idempotencyKey: string;

  /** Immutable once assigned. */
  @Property({ length: 128, nullable: true })
  providerPaymentReference?: string | null;

  /** Short-lived provider URL the payer is sent to. */
  @Property({ type: 'text', nullable: true })
  redirectUrl?: string | null;

  @Property({ type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  @Property({ length: 64, nullable: true })
  failureCode?: string | null;

  @Property({ length: 255, nullable: true })
  failureDetailSanitized?: string | null;

  @ManyToOne(() => UserEntity)
  initiatedBy: UserEntity;

  @Property({ type: 'timestamptz', nullable: true })
  confirmedAt?: Date | null;

  /** Set when verification disagreed with what was expected; see the admin queue. */
  @Enum({ items: () => PaymentReviewReason, nullable: true })
  reviewReason?: PaymentReviewReason | null;

  /** When the reconciler next asks the provider about this open attempt. */
  @Property({ type: 'timestamptz', nullable: true })
  @Index()
  reconcileAfter?: Date | null;

  @Property()
  reconcileChecks: number = 0;
}
