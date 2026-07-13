import {
  BigIntType,
  Collection,
  Entity,
  Enum,
  Index,
  ManyToOne,
  OneToMany,
  Property,
  Unique,
} from '@mikro-orm/core';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyChannelType } from 'src/agency/agency.constants';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import {
  TourCapacityStatus,
  TourPriceBasis,
  TourSourceStatus,
} from './tour.constants';
import { TourVariantEntity } from './tour-variant.entity';

/**
 * The single tour schema every service reads from (E1-1, Invariant 2).
 * Extractable fields are nullable on purpose: a missing value is stored and
 * displayed as an explicit "نامشخص", never guessed (Invariant 4).
 *
 * Identity is two-layered (docs/engine/e1-extraction-engine.md §8):
 * `(agency, channel, externalId)` tracks *this agency's tour* across crawls
 * (new/updated/removed); `fingerprint` groups *the same market tour* across
 * agencies for dedup (E1-8).
 */
@Entity()
@Unique({ properties: ['agency', 'channel', 'externalId'] })
export class TourEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  agency: AgencyEntity;

  /** Exact channel row the tour came from, when ingested from a channel. */
  @ManyToOne(() => AgencyChannelEntity, { nullable: true })
  sourceChannel?: AgencyChannelEntity;

  @Enum(() => AgencyChannelType)
  channel: AgencyChannelType;

  /** The source site's own identifier, preserved verbatim when it exists. */
  @Property({ nullable: true })
  @Index()
  externalId?: string;

  @Property({ nullable: true })
  sourceUrl?: string;

  @Property({ type: 'json', nullable: true })
  images?: string[];

  // --- what ---

  @Property({ nullable: true })
  title?: string;

  @Property({ nullable: true })
  @Index()
  destination?: string;

  @Property({ nullable: true })
  origin?: string;

  /**
   * Denormalized only when the tour has exactly one hotel option — the sink
   * copies it from the single variant for cheap list rendering. Multi-option
   * tours leave it null; read the options from {@link variants} (M2.5).
   */
  @Property({ nullable: true })
  hotelName?: string;

  @Property({ nullable: true })
  hotelStars?: number;

  @Property({ nullable: true })
  flightType?: string;

  @Property({ nullable: true })
  nights?: number;

  @Property({ type: 'json', nullable: true })
  services?: string[];

  // --- when (ISO + original source string, Jalali round-trip safety) ---

  @Property({ type: 'timestamp', nullable: true })
  departureDate?: Date;

  @Property({ type: 'timestamp', nullable: true })
  returnDate?: Date;

  @Property({ nullable: true })
  departureDateRaw?: string;

  @Property({ nullable: true })
  returnDateRaw?: string;

  // --- price (a *range* over variants: "از X تا Y") ---

  /**
   * The tour's *starting* price ("از قیمت"). When variants exist the sink
   * derives this from the cheapest one; otherwise it holds the page's own
   * stated price. See {@link priceToAmount} for the top of the range.
   */
  @Property({ type: new BigIntType('number'), nullable: true })
  priceAmount?: number;

  /** Top of the price range — the most expensive variant. Null when unknown. */
  @Property({ type: new BigIntType('number'), nullable: true })
  priceToAmount?: number;

  /** ISO-ish currency code; 'IRT' = تومان (market convention). */
  @Property({ default: 'IRT' })
  priceCurrency: string = 'IRT';

  @Enum({ items: () => TourPriceBasis, default: TourPriceBasis.UNKNOWN })
  priceBasis: TourPriceBasis = TourPriceBasis.UNKNOWN;

  /** Sellable combinations (flight + hotel option) under this tour (M2.5). */
  @OneToMany(() => TourVariantEntity, (variant) => variant.tour, {
    orderBy: { sortOrder: 'ASC' },
  })
  variants = new Collection<TourVariantEntity>(this);

  // --- capacity & freshness (E1-4 / E8 depend on these) ---

  @Enum({
    items: () => TourCapacityStatus,
    default: TourCapacityStatus.UNKNOWN,
  })
  capacityStatus: TourCapacityStatus = TourCapacityStatus.UNKNOWN;

  /** Last explicit confirmation by the agency ("تایید شده‌ی ۱ ساعت پیش"). */
  @Property({ type: 'timestamp', nullable: true })
  capacityConfirmedAt?: Date;

  /** Last time the tour was seen in its source channel. */
  @Property({ type: 'timestamp' })
  sourceSeenAt: Date = new Date();

  @Enum({ items: () => TourSourceStatus, default: TourSourceStatus.ACTIVE })
  sourceStatus: TourSourceStatus = TourSourceStatus.ACTIVE;

  // --- dedup & provenance ---

  /** Canonical cross-agency identity (E1-8) — see tour.fingerprint.ts. */
  @Property({ nullable: true })
  @Index()
  fingerprint?: string;

  /** Untouched source payload, kept for re-processing without re-crawling. */
  @Property({ type: 'json', nullable: true })
  raw?: Record<string, unknown>;
}
