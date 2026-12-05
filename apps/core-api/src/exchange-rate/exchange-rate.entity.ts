import { DecimalType, Entity, Index, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';

/**
 * One provider observation of a currency's toman value. A row is written when
 * the provider reports a new `observedAt`; refetching an unchanged rate only
 * moves `checkedAt`, which is also what spaces provider calls across restarts
 * and processes. Rows are kept: an order's snapshot can be traced back to the
 * observation it used.
 */
@Entity()
@Unique({ properties: ['currency', 'observedAt'] })
@Index({ properties: ['currency', 'observedAt'] })
export class ExchangeRateEntity extends BaseEntity {
  /** ISO-ish code as stored on tours (`USD`, `EUR`, `AED`). */
  @Property({ length: 3 })
  currency: string;

  /** Toman for one unit of {@link currency}. */
  @Property({ type: new DecimalType('number'), precision: 20, scale: 6 })
  tomanRate: number;

  @Property({ length: 32 })
  source: string;

  /** When the provider last updated this rate. */
  @Property({ type: 'timestamp' })
  observedAt: Date;

  /** The last fetch that returned this observation. */
  @Property({ type: 'timestamp' })
  @Index()
  checkedAt: Date;
}
