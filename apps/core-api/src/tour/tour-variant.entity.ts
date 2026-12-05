import {
  BigIntType,
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { HotelEntity } from 'src/hotel/hotel.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import {
  TourCapacityStatus,
  TourHotelMatch,
  TourPriceBasis,
  TourSourceStatus,
} from './tour.constants';
import { TourEntity } from './tour.entity';

/**
 * A sellable combination under a tour (M2.5, docs/engine/tour-variants-and-pricing.md).
 * The real SKU is *flight + hotel option (+ room occupancy)*, so a tour with
 * multiple hotel options has one variant per option; a single-hotel tour has
 * exactly one. The tour itself is the product (a price *range*), the variant is
 * the priced unit.
 *
 * Same invariants as {@link TourEntity}: extractable fields are nullable and a
 * missing value is an explicit unknown, never guessed. Sites don't give
 * variants stable ids, so identity within a tour is `variantKey` — the
 * normalized `(hotelName, roomBasis)` pair (see tour.variant.helper.ts), with
 * the catalog hotel id appended only when two hotels of one name would
 * otherwise collide.
 */
@Entity()
@Unique({ properties: ['tour', 'variantKey'] })
export class TourVariantEntity extends BaseEntity {
  @ManyToOne(() => TourEntity, { deleteRule: 'cascade' })
  tour: TourEntity;

  /** Identity within the owning tour — normalized (hotelName, roomBasis). */
  @Property()
  @Index()
  variantKey: string;

  /**
   * The option's hotel text as saved — what tours, cards and order snapshots
   * show. A new catalog selection saves the hotel's display name; reconciling
   * or correcting the catalog later never rewrites it.
   */
  @Property({ nullable: true })
  hotelName?: string;

  /**
   * The shared catalog hotel this option offers, when known
   * (docs/engine/tour-variants-and-pricing.md §Shared hotel catalog). Linking
   * a proposal to its survivor repoints this in place.
   */
  @ManyToOne(() => HotelEntity, { nullable: true, deleteRule: 'set null' })
  @Index()
  hotel?: HotelEntity | null;

  /**
   * What the last crawl concluded about {@link hotel} for an option it has not
   * linked yet, or `matched` when it set the link (tour.hotel-match.service.ts).
   * Never set for manual options. A crawl never replaces or clears a link.
   */
  @Enum({ items: () => TourHotelMatch, nullable: true })
  @Index()
  hotelMatch?: TourHotelMatch | null;

  @Property({ nullable: true })
  hotelStars?: number;

  /** Occupancy/room basis as stated by the source (e.g. دو تخته / سینگل). */
  @Property({ nullable: true })
  roomBasis?: string;

  /** Only when it genuinely differs per variant; otherwise the tour's holds. */
  @Property({ nullable: true })
  flightType?: string;

  @Property({ type: new BigIntType('number'), nullable: true })
  priceAmount?: number;

  /** ISO-ish currency code; read off the price text, never assumed (M2 lesson). */
  @Property({ default: 'IRT' })
  priceCurrency: string = 'IRT';

  /**
   * A second price component the source adds on top of {@link priceAmount},
   * in its own currency: the toman in "990 دلار + 149,900,000 تومان". Null
   * when the price is a single amount. docs/engine/tour-variants-and-pricing.md
   * §Mixed-currency prices.
   */
  @Property({ type: new BigIntType('number'), nullable: true })
  priceAddOnAmount?: number | null;

  @Property({ length: 3, nullable: true })
  priceAddOnCurrency?: string | null;

  @Enum({ items: () => TourPriceBasis, default: TourPriceBasis.UNKNOWN })
  priceBasis: TourPriceBasis = TourPriceBasis.UNKNOWN;

  /** Per-option availability ("این آپشن پر شد"). */
  @Enum({
    items: () => TourCapacityStatus,
    default: TourCapacityStatus.UNKNOWN,
  })
  capacityStatus: TourCapacityStatus = TourCapacityStatus.UNKNOWN;

  /**
   * Last explicit confirmation of {@link capacityStatus} by a human, mirroring
   * `TourEntity.capacityConfirmedAt` — and carrying the same weight: once it is
   * set, extraction never writes this option's capacity again. Capacity belongs
   * to the agency on *every* tour, crawled or not
   * (docs/engine/e4-agency-shell.md §2.7).
   */
  @Property({ type: 'timestamp', nullable: true })
  capacityConfirmedAt?: Date;

  /** Source page order — sites rank options ascending by price. */
  @Property({ nullable: true })
  sortOrder?: number;

  /** Cross-agency SKU identity (E1-8) — see tour.fingerprint.ts. */
  @Property({ nullable: true })
  @Index()
  fingerprint?: string;

  @Property({ type: 'timestamp' })
  sourceSeenAt: Date = new Date();

  @Enum({ items: () => TourSourceStatus, default: TourSourceStatus.ACTIVE })
  sourceStatus: TourSourceStatus = TourSourceStatus.ACTIVE;

  /** Untouched extracted group, kept for re-processing without re-crawling. */
  @Property({ type: 'json', nullable: true })
  raw?: Record<string, unknown>;
}
