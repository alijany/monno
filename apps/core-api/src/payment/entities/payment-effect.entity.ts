import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  OneToOne,
  Property,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { PaymentEffectStatus } from '../payment.constants';
import { PayableEntity } from './payable.entity';
import { PaymentSettlementEntity } from './payment-settlement.entity';

/**
 * The durable "tell the domain its payable was paid" step. Written in the same
 * transaction as the settlement, delivered afterwards by the effect worker to
 * the purpose's handler until applied. Settlement and the domain effect are
 * separate steps: a crash between them delays the effect, never loses or
 * repeats it.
 *
 * Generalises the design doc's `BillingTransition` to any purpose.
 */
@Entity()
@Index({ properties: ['status', 'nextAttemptAt'] })
export class PaymentEffectEntity extends BaseEntity {
  @ManyToOne(() => PayableEntity)
  payable: PayableEntity;

  @OneToOne(() => PaymentSettlementEntity, { owner: true, unique: true })
  settlement: PaymentSettlementEntity;

  @Property({ length: 64 })
  purpose: string;

  @Enum({ items: () => PaymentEffectStatus })
  status: PaymentEffectStatus = PaymentEffectStatus.PENDING;

  @Property()
  attemptCount: number = 0;

  @Property({ type: 'timestamptz' })
  nextAttemptAt: Date;

  @Property({ length: 255, nullable: true })
  lastErrorCode?: string | null;

  @Property({ type: 'timestamptz', nullable: true })
  appliedAt?: Date | null;
}
