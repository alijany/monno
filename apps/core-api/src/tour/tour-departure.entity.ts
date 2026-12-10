import {
  BigIntType,
  Entity,
  Enum,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { TourCapacityStatus, TourSourceStatus } from './tour.constants';
import { TourEntity } from './tour.entity';

/**
 * One date a tour leaves on (docs/engine/tour-variants-and-pricing.md
 * §Departures). A source that offers one tour on several dates is still one
 * {@link TourEntity}; the tour's own `departureDate`/`returnDate` are derived
 * from these rows. An agency's hand-entered tour has one row per date it
 * lists; an admin-entered tour has none.
 */
@Entity()
@Unique({ properties: ['tour', 'departureDate'] })
export class TourDepartureEntity extends BaseEntity {
  @ManyToOne(() => TourEntity, { deleteRule: 'cascade' })
  tour: TourEntity;

  /** Identity within the owning tour. */
  @Property({ type: 'timestamp' })
  departureDate: Date;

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

  @Enum({
    items: () => TourCapacityStatus,
    default: TourCapacityStatus.UNKNOWN,
  })
  capacityStatus: TourCapacityStatus = TourCapacityStatus.UNKNOWN;

  /** `removed` once a complete crawl's page no longer lists the date. */
  @Enum({ items: () => TourSourceStatus, default: TourSourceStatus.ACTIVE })
  sourceStatus: TourSourceStatus = TourSourceStatus.ACTIVE;

  /**
   * Seats Monno can sell on this date (docs/engine/partner-sales.md §Bookings
   * **Capacity**). Set only by the agency; the crawl never writes it.
   */
  @Property({ nullable: true })
  seatCapacity?: number | null;

  /** Source page order. */
  @Property({ nullable: true })
  sortOrder?: number;
}
