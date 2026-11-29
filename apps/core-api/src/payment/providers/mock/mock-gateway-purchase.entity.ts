import { BigIntType, Entity, Enum, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';

export enum MockPurchaseStatus {
  PENDING = 'pending',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  ABANDONED = 'abandoned',
}

/**
 * The mock gateway's own state, persisted so integration tests and dev runs
 * can prove callback recovery across a restart — an in-memory map cannot.
 */
@Entity({ tableName: 'mock_gateway_purchase' })
export class MockGatewayPurchaseEntity extends BaseEntity {
  /** The gateway's purchase id, returned as the provider payment reference. */
  @Property({ length: 64 })
  @Unique()
  reference: string;

  /** The client reference the core sent: the attempt's public id. */
  @Property({ type: 'uuid' })
  @Unique()
  attemptPublicId: string;

  @Property({ type: new BigIntType('number') })
  amountMinor: number;

  @Property({ length: 3 })
  currencyCode: string;

  /** What the gateway reports as collected; tests change it to simulate a mismatch. */
  @Property({ type: new BigIntType('number'), nullable: true })
  collectedAmountMinor?: number | null;

  @Property({ length: 255 })
  description: string;

  @Property({ type: 'text' })
  returnUrl: string;

  @Enum({ items: () => MockPurchaseStatus })
  status: MockPurchaseStatus = MockPurchaseStatus.PENDING;

  /** How many verify/inquire calls still time out before the gateway answers. */
  @Property()
  pendingTimeouts: number = 0;
}
