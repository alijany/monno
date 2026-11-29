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
import { PayableStatus } from '../payment.constants';

/**
 * Something a user owes, owned by the payment core.
 *
 * A domain record (a subscription invoice, a tour order) owns exactly one
 * payable through its own foreign key; the core never points back at it. The
 * registered `purpose` key is all the core knows about the domain: it picks
 * the settlement handler. There is deliberately no product type, product id
 * or free-form metadata here.
 */
@Entity()
export class PayableEntity extends BaseEntity {
  @Property({ type: 'uuid' })
  @Unique()
  publicId: string;

  /** A key registered with `PayableService.registerPayableHandler`. */
  @Property({ length: 64 })
  purpose: string;

  /** Safe integer in the currency's minor unit; set by the domain, never the client. */
  @Property({ type: new BigIntType('number') })
  amountMinor: number;

  @Property({ length: 3 })
  currencyCode: string;

  @ManyToOne(() => UserEntity)
  @Index()
  payer: UserEntity;

  @Enum({ items: () => PayableStatus })
  @Index()
  status: PayableStatus = PayableStatus.OPEN;

  @Property({ type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  /** Where the attempt page sends the payer afterwards: a server-set relative path. */
  @Property({ length: 512 })
  returnPath: string;

  @Property({ length: 120 })
  description: string;

  @Property({ type: 'timestamptz', nullable: true })
  settledAt?: Date | null;
}
