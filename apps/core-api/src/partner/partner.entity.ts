import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  OneToOne,
  Property,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import { PartnerChannel, PartnerStatus } from './partner.constants';

/**
 * A person selling agency tours through Veravoy (E10-1).
 *
 * Deliberately not a role. Who acts for a partner is the one `owner` column,
 * and every applicant route resolves the row from the session user — never
 * from an id in the path or body — so a forgotten check finds nothing rather
 * than someone else's application. The identity evidence in v1 is that owner's
 * verified sign-in account; there is no document upload.
 */
@Entity()
export class PartnerEntity extends BaseEntity {
  /** One partner per user. */
  @OneToOne(() => UserEntity, { owner: true, unique: true })
  owner: UserEntity;

  /**
   * The DNS label of `{slug}.veravoy.com`. Unique across every row whatever its
   * status, and fixed after the first approval (`isSlugLocked`).
   */
  @Property({ length: 30, unique: true })
  slug: string;

  @Property({ length: 80 })
  displayName: string;

  @Property({ type: 'text', nullable: true })
  bio?: string;

  /** 1–5 declared promotion channels. JSON until something needs to query them. */
  @Property({ type: 'json' })
  channels: PartnerChannel[];

  @Property({ type: 'text' })
  audienceDescription: string;

  @Enum({ items: () => PartnerStatus })
  @Index()
  status: PartnerStatus = PartnerStatus.PENDING;

  /**
   * The note on the latest decision. Shown to the applicant on a rejection or
   * suspension, so it is written for them, not as an internal remark.
   */
  @Property({ type: 'text', nullable: true })
  reviewNote?: string;

  @ManyToOne(() => UserEntity, { nullable: true })
  reviewedBy?: UserEntity;

  @Property({ type: 'timestamp', nullable: true })
  reviewedAt?: Date;

  /** When the application last entered review — reset when a rejection is answered. */
  @Property({ type: 'timestamp' })
  appliedAt: Date;
}
