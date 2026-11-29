import { Entity, Index, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { TourEntity } from 'src/tour/tour.entity';
import { PartnerEntity } from './partner.entity';

/**
 * One successful hand-off from a partner storefront to Veravoy (E10-5).
 *
 * Created only by the claim endpoint from a valid signed token, never from an
 * unsigned value. Rows are history: a later claim does not touch an earlier
 * one, it links to it through {@link previous} and replaces the cookie, so the
 * last hand-off wins while the chain that led to it stays explainable.
 */
@Entity()
export class PartnerAttributionEntity extends BaseEntity {
  /** The opaque id the `vv_partner_attr` cookie carries. */
  @Property({ type: 'uuid' })
  @Unique()
  key: string;

  @ManyToOne(() => PartnerEntity)
  @Index()
  partner: PartnerEntity;

  /**
   * The offer and tour the traveler was handed off on. Evidence only — an
   * order is credited at its own tour's offer — so an admin deleting the tour
   * clears them rather than being blocked by history.
   */
  @ManyToOne(() => PartnerOfferEntity, {
    nullable: true,
    deleteRule: 'set null',
  })
  offer?: PartnerOfferEntity | null;

  @ManyToOne(() => TourEntity, { nullable: true, deleteRule: 'set null' })
  tour?: TourEntity | null;

  @Property({ type: 'timestamp' })
  claimedAt: Date;

  @Property({ type: 'timestamp' })
  expiresAt: Date;

  /** The claim the incoming cookie named when this one replaced it. */
  @ManyToOne(() => PartnerAttributionEntity, {
    nullable: true,
    deleteRule: 'set null',
  })
  previous?: PartnerAttributionEntity | null;
}
