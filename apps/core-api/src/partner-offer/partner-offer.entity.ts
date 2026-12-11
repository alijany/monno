import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  OneToOne,
  Property,
} from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { TourEntity } from 'src/tour/tour.entity';
import { UserEntity } from 'src/user/user.entity';
import {
  PartnerOfferPolicy,
  PartnerOfferStatus,
} from './partner-offer.constants';

/**
 * An agency's terms for letting sales partners sell one of its tours (E10-2).
 *
 * One row per tour, ever: closing and reopening reuse it, so the row is the
 * tour's partner-sales state rather than a history. Whether partners can see
 * it is not stored — it is `open` plus the public-listing rule
 * (`tour.visibility.ts`), so a tour that departs or loses its price drops out
 * without anyone closing the offer.
 */
@Entity()
export class PartnerOfferEntity extends BaseEntity {
  @OneToOne(() => TourEntity, {
    owner: true,
    unique: true,
    deleteRule: 'cascade',
  })
  tour: TourEntity;

  /** Denormalised from the tour so partner-side reads can filter by agency. */
  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  @Enum({ items: () => PartnerOfferStatus })
  @Index()
  status: PartnerOfferStatus;

  /** 1–10000; never a float. */
  @Property()
  commissionBasisPoints: number;

  /** When the current rate took effect — set on opening and on every change. */
  @Property({ type: 'timestamp' })
  rateChangedAt: Date;

  /**
   * Whether this tour's bookings are paid at once and confirmed afterwards
   * (`true`) or quoted by the agency first (`false`). Null follows the
   * agency's default (`AgencyEntity.instantCheckout`); kept across closing
   * and reopening like the rest of the row. See `partner-offer.instant.ts`.
   */
  @Property({ type: 'boolean', nullable: true })
  instantCheckout: boolean | null = null;

  @Enum({ items: () => PartnerOfferPolicy })
  cancellationPolicy: PartnerOfferPolicy;

  /** The agency's acceptance of {@link cancellationPolicy}, renewed on every opening. */
  @Property({ type: 'timestamp' })
  policyAcceptedAt: Date;

  @ManyToOne(() => UserEntity)
  policyAcceptedBy: UserEntity;

  @Property({ type: 'timestamp' })
  openedAt: Date;

  @ManyToOne(() => UserEntity)
  openedBy: UserEntity;

  /** Set while closed; cleared when the offer is opened again. */
  @Property({ type: 'timestamp', nullable: true })
  closedAt?: Date;

  @ManyToOne(() => UserEntity, { nullable: true })
  closedBy?: UserEntity;
}
