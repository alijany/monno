import { Entity, Index, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { PartnerEntity } from 'src/partner/partner.entity';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';

/**
 * One offer an approved partner has chosen to promote (E10-3); the partner's
 * rows in `position` order are the list their storefront shows.
 *
 * The row outlives the offer's listing: an offer that closes or stops being
 * listed keeps its row and is reported unavailable, so the partner's order is
 * not lost if the agency reopens it. Positions are relative, not dense —
 * removing a row leaves a gap, and only a reorder renumbers.
 */
@Entity()
@Unique({ properties: ['partner', 'offer'] })
export class PartnerSelectionEntity extends BaseEntity {
  @ManyToOne(() => PartnerEntity, { deleteRule: 'cascade' })
  @Index()
  partner: PartnerEntity;

  /** The offer row is reused across close/reopen, so this survives both. */
  @ManyToOne(() => PartnerOfferEntity, { deleteRule: 'cascade' })
  offer: PartnerOfferEntity;

  @Property()
  position: number;

  @Property({ type: 'timestamp' })
  selectedAt: Date;
}
