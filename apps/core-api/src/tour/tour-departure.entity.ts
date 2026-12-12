import {
  BigIntType,
  Entity,
  Enum,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { TourSourceStatus } from './tour.constants';
import { TourEntity } from './tour.entity';

/**
 * One date a tour leaves on, and the only place its capacity is kept
 * (docs/engine/tour-variants-and-pricing.md §11). A source that offers one tour
 * on several dates is still one {@link TourEntity}; the tour's own
 * `departureDate`/`returnDate` are derived from these rows.
 *
 * Every tour has at least one row: a tour that announces no date has a single
 * one without `departureDate`, so there is always something to mark full and
 * to count seats on.
 */
@Entity()
@Unique({ properties: ['tour', 'departureDate'] })
export class TourDepartureEntity extends BaseEntity {
  @ManyToOne(() => TourEntity, { deleteRule: 'cascade' })
  tour: TourEntity;

  /** Identity within the owning tour; null while no date is announced. */
  @Property({ type: 'timestamp', nullable: true })
  departureDate?: Date | null;

  @Property({ type: 'timestamp', nullable: true })
  returnDate?: Date;

  /** The source's own date text, shown when no date parsed from it. */
  @Property({ nullable: true })
  departureDateRaw?: string;

  @Property({ nullable: true })
  returnDateRaw?: string;

  /** Set only when the source states a price on the departure itself. */
  @Property({ type: new BigIntType('number'), nullable: true })
  priceAmount?: number | null;

  @Property({ length: 3, nullable: true })
  priceCurrency?: string | null;

  @Property({ type: new BigIntType('number'), nullable: true })
  priceAddOnAmount?: number | null;

  @Property({ length: 3, nullable: true })
  priceAddOnCurrency?: string | null;

  /**
   * Stated full, by the source or by a person. Not the whole answer: a date
   * whose counted seats are all held is sold out too (`tour.availability.ts`).
   */
  @Property({ default: false })
  soldOut: boolean = false;

  /**
   * When a person last set {@link soldOut}, either way. Once set, the crawl
   * never writes the flag again (docs/engine/e4-agency-shell.md §2.7).
   */
  @Property({ type: 'timestamp', nullable: true })
  soldOutConfirmedAt?: Date | null;

  /** `removed` once a complete crawl's page no longer lists the date. */
  @Enum({ items: () => TourSourceStatus, default: TourSourceStatus.ACTIVE })
  sourceStatus: TourSourceStatus = TourSourceStatus.ACTIVE;

  /**
   * Seats Monno can sell on this date, shared by every hotel option
   * (docs/engine/partner-sales.md §Bookings **Capacity**). Null is no count:
   * the agency confirms the seats itself. Set only by the agency; the crawl
   * never writes it, and changing it never touches seats orders already hold.
   */
  @Property({ type: 'integer', nullable: true })
  seatCapacity?: number | null;

  /** Source page order. */
  @Property({ nullable: true })
  sortOrder?: number;
}
