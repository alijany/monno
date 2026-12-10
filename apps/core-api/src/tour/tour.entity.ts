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
import { CityEntity } from 'src/locations/city.entity';
import { CountryEntity } from 'src/locations/country.entity';
import { LocationCandidate } from 'src/locations/locations.resolver.service';
import {
  AppLocale,
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
} from 'src/libs/i18n/i18n.constants';
import {
  TourCapacityStatus,
  TourLocationResolution,
  TourPriceBasis,
  TourSourceStatus,
} from './tour.constants';
import { TourDepartureEntity } from './tour-departure.entity';
import { TourVariantEntity } from './tour-variant.entity';

/** Provenance and change-detection record for one crawled tour image. */
export interface TourImageSource {
  source: string;
  stored: string;
  hash: string;
}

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

  /**
   * The language this tour's free text is written in, copied from
   * {@link sourceChannel} when the sink writes the row. Denormalized for the
   * same reason {@link hotelName} is: the public listing must not join to a
   * channel to decide whether a visitor can read the title. Panel-entered
   * tours have no channel and keep the default
   * (`docs/engine/localization.md` §"Crawled content").
   */
  @Enum({ items: () => [...SUPPORTED_LOCALES], default: DEFAULT_LOCALE })
  contentLanguage: AppLocale = DEFAULT_LOCALE;

  /** The source site's own identifier, preserved verbatim when it exists. */
  @Property({ nullable: true })
  @Index()
  externalId?: string;

  @Property({ type: 'string', nullable: true })
  sourceUrl?: string | null;

  @Property({ type: 'json', nullable: true })
  images?: string[];

  /**
   * Source-site URL mapped to our stored object. Crawled tours use this to
   * avoid downloading unchanged images; hand-entered tours leave it empty.
   */
  @Property({ type: 'json', nullable: true })
  imageSources?: TourImageSource[];

  // --- what ---

  @Property({ nullable: true })
  title?: string;

  /**
   * The destination exactly as the source published it. Kept forever as the
   * provenance record and the display/search fallback — the structured
   * references below are derived from it, never a replacement for it
   * (docs/engine/tour-destination-resolution.md §2).
   */
  @Property({ nullable: true })
  @Index()
  destination?: string;

  @Property({ nullable: true })
  origin?: string;

  // --- structured destination (docs/engine/tour-destination-resolution.md) ---

  /**
   * Set only when {@link destination} matched exactly one real place. Null for
   * ambiguous or unmatched text — an unresolvable destination stays unresolved
   * rather than being pinned to a plausible-but-wrong city (Invariant 4).
   */
  @ManyToOne(() => CityEntity, { nullable: true })
  @Index()
  destinationCity?: CityEntity;

  /**
   * The destination's country: derived from {@link destinationCity} when a city
   * resolved, or matched directly when the source only named a country
   * ("اندونزی"). Denormalized so country-level filtering is one predicate
   * regardless of how deep the match went.
   */
  @ManyToOne(() => CountryEntity, { nullable: true })
  @Index()
  destinationCountry?: CountryEntity;

  /**
   * The departure city: picked in the panel, or resolved from {@link origin}
   * by the same never-guess rule as the destination. Only a single exact match
   * sets it; anything else leaves it null with the raw text kept. Origins are
   * cities by nature, so there is no country fallback or review status.
   */
  @ManyToOne(() => CityEntity, { nullable: true })
  @Index()
  originCity?: CityEntity;

  @Enum({
    items: () => TourLocationResolution,
    default: TourLocationResolution.PENDING,
  })
  destinationResolution: TourLocationResolution =
    TourLocationResolution.PENDING;

  /**
   * The colliding places, stored only when resolution was AMBIGUOUS — without
   * them a reviewer re-derives the collision by hand every time.
   */
  @Property({ type: 'json', nullable: true })
  destinationResolutionCandidates?: LocationCandidate[];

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

  /**
   * On a tour with {@link departures}, these four are its *next* departure,
   * derived from the rows (tour.departure.ts) rather than extracted. Without
   * rows they are the tour's one stated departure.
   */
  @Property({ type: 'timestamp', nullable: true })
  departureDate?: Date;

  @Property({ type: 'timestamp', nullable: true })
  returnDate?: Date;

  @Property({ nullable: true })
  departureDateRaw?: string;

  @Property({ nullable: true })
  returnDateRaw?: string;

  /** Every date the source offers this tour on; none for a manual tour. */
  @OneToMany(() => TourDepartureEntity, (departure) => departure.tour, {
    orderBy: { departureDate: 'ASC' },
  })
  departures = new Collection<TourDepartureEntity>(this);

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

  /**
   * The starting price's second component, in {@link priceAddOnCurrency}:
   * the toman in "990 دلار + 149,900,000 تومان". Null for a single-amount
   * price. docs/engine/tour-variants-and-pricing.md §Mixed-currency prices.
   */
  @Property({ type: new BigIntType('number'), nullable: true })
  priceAddOnAmount?: number | null;

  @Property({ length: 3, nullable: true })
  priceAddOnCurrency?: string | null;

  /**
   * The add-on of the top of the range ({@link priceToAmount}). A range is
   * only stored between options stated in the same currencies, so it shares
   * {@link priceAddOnCurrency}.
   */
  @Property({ type: new BigIntType('number'), nullable: true })
  priceToAddOnAmount?: number | null;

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

  /**
   * The seats the agency says this departure can sell on Monno (E10-7),
   * shared by every hotel option. Null is unknown, which sends bookings to the
   * agency-quote path; zero is sold out. Only the agency sets it — the crawl
   * never does — and changing it never touches existing holds: remaining
   * seats are this less the seats orders currently hold, floored at zero
   * (docs/engine/partner-sales.md §Bookings).
   */
  @Property({ type: 'integer', nullable: true })
  seatCapacity?: number | null;

  /** Last time the tour was seen in its source channel. */
  @Property({ type: 'timestamp' })
  sourceSeenAt: Date = new Date();

  /**
   * When that observation is overdue: the second expected crawl after it,
   * frozen under the schedule in effect when it was taken. Null on a crawled
   * tour means freshness is unknown (no enabled schedule); a hand-entered
   * tour has no source observation and never carries one (`tour.freshness.ts`).
   */
  @Property({ type: 'timestamp', nullable: true })
  sourceFreshUntil?: Date;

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
