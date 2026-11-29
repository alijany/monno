import {
  BigIntType,
  Entity,
  Enum,
  Index,
  ManyToOne,
  OneToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import {
  PaymentReviewReason,
  SettlementVerificationSource,
} from '../payment.constants';
import { PayableEntity } from './payable.entity';
import { PaymentAttemptEntity } from './payment-attempt.entity';

/**
 * Immutable evidence that money arrived, written only by the settlement
 * transaction after authoritative verification. A settlement is real money
 * even when it cannot be applied: one for an expired, canceled or already
 * settled payable is still recorded, carries a `reviewReason`, and produces no
 * effect.
 */
@Entity()
@Unique({ properties: ['provider', 'providerSettlementReference'] })
export class PaymentSettlementEntity extends BaseEntity {
  @Property({ type: 'uuid' })
  @Unique()
  publicId: string;

  @ManyToOne(() => PayableEntity)
  @Index()
  payable: PayableEntity;

  @OneToOne(() => PaymentAttemptEntity, { owner: true, unique: true })
  paymentAttempt: PaymentAttemptEntity;

  @Property({ length: 32 })
  provider: string;

  @Property({ length: 64 })
  providerAccountKey: string;

  @Property({ length: 128, nullable: true })
  providerSettlementReference?: string | null;

  /** Deterministic identity of the money movement; the last line against a double record. */
  @Property({ length: 255 })
  @Unique()
  settlementKey: string;

  @Property({ type: new BigIntType('number') })
  amountMinor: number;

  @Property({ length: 3 })
  currencyCode: string;

  @Property({ type: 'timestamptz' })
  occurredAt: Date;

  @Property({ type: 'timestamptz' })
  verifiedAt: Date;

  @Enum({ items: () => SettlementVerificationSource })
  verificationSource: SettlementVerificationSource;

  @Property({ type: 'json', nullable: true })
  sanitizedMetadata?: Record<string, string | number | boolean> | null;

  @Enum({ items: () => PaymentReviewReason, nullable: true })
  reviewReason?: PaymentReviewReason | null;
}
