import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { ProviderEventStatus } from '../payment.constants';
import { PaymentAttemptEntity } from './payment-attempt.entity';

/**
 * The durable inbox for provider callbacks and webhooks. The HTTP endpoint
 * only persists and acknowledges; a worker verifies with the provider. An
 * event is a signal to verify, never proof that money moved.
 *
 * `providerAccountKey` is not nullable on purpose: PostgreSQL treats NULLs as
 * distinct, so a nullable column would let the same event in twice.
 */
@Entity()
@Unique({ properties: ['provider', 'providerAccountKey', 'providerEventKey'] })
@Index({ properties: ['status', 'nextAttemptAt'] })
export class ProviderEventEntity extends BaseEntity {
  @Property({ length: 32 })
  provider: string;

  @Property({ length: 64 })
  providerAccountKey: string;

  /** The provider's event id, or a key derived from stable references and the event kind. */
  @Property({ length: 255 })
  providerEventKey: string;

  @ManyToOne(() => PaymentAttemptEntity, { nullable: true })
  paymentAttempt?: PaymentAttemptEntity | null;

  /** The attempt the event names, kept even when no attempt matched it. */
  @Property({ length: 64, nullable: true })
  attemptPublicId?: string | null;

  @Property({ length: 128, nullable: true })
  providerPaymentReference?: string | null;

  @Property({ type: 'timestamptz' })
  receivedAt: Date;

  @Enum({ items: () => ProviderEventStatus })
  status: ProviderEventStatus = ProviderEventStatus.RECEIVED;

  @Property()
  attemptCount: number = 0;

  @Property({ type: 'timestamptz', nullable: true })
  nextAttemptAt?: Date | null;

  @Property({ type: 'json', nullable: true })
  payloadSanitized?: Record<string, string | number | boolean> | null;

  @Property({ length: 64, nullable: true })
  lastErrorCode?: string | null;
}
