import {
  ArrayType,
  Check,
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CityEntity } from 'src/locations/city.entity';
import {
  HOTEL_STARS_MAX,
  HOTEL_STARS_MIN,
  HotelAdminField,
  HotelOrigin,
  HotelStatus,
} from './hotel.constants';
import type {
  HotelPinEvidence,
  NamadOfficial,
} from './namad/namad-import.schema';

/**
 * One property in the shared hotel catalog
 * (docs/engine/tour-variants-and-pricing.md §Shared hotel catalog).
 *
 * `id` is the Monno hotel ID: permanent, never reassigned, and independent of
 * any source's own identifier. Equal names are never merged — two properties
 * with one name, even in one city, are two rows.
 *
 * The pin is the property's own point and is optional; it is never copied from
 * the city's representative point.
 *
 * An agency's proposal is a row like any other, `pending` and visible to its
 * proposer alone until an admin approves it or links it to the hotel it
 * duplicates.
 */
@Entity({ tableName: 'hotels' })
@Check({
  name: 'hotels_location_pair_check',
  expression: '(latitude IS NULL) = (longitude IS NULL)',
})
@Check({
  name: 'hotels_linked_to_check',
  expression: `(status = 'linked') = (linked_to_id IS NOT NULL)`,
})
@Check({
  name: 'hotels_stars_check',
  expression: `stars IS NULL OR (stars >= ${HOTEL_STARS_MIN} AND stars <= ${HOTEL_STARS_MAX})`,
})
export class HotelEntity extends BaseEntity {
  @Enum({ items: () => HotelStatus, default: HotelStatus.APPROVED })
  status: HotelStatus = HotelStatus.APPROVED;

  @Enum({ items: () => HotelOrigin })
  origin: HotelOrigin;

  /** Values an admin supplied or corrected; a later import must keep them. */
  @Property({ type: ArrayType, default: [] })
  adminFields: HotelAdminField[] = [];

  /** The agency that proposed it; set only when `origin` is `agency`. */
  @ManyToOne(() => AgencyEntity, { nullable: true, deleteRule: 'set null' })
  @Index()
  proposedBy?: AgencyEntity | null;

  /** The existing hotel a linked proposal turned out to be. */
  @ManyToOne(() => HotelEntity, { nullable: true })
  linkedTo?: HotelEntity | null;

  @ManyToOne(() => CityEntity)
  @Index()
  city: CityEntity;

  /** The name the catalog shows; required. */
  @Property()
  name: string;

  @Property({ nullable: true })
  nameFa?: string;

  /** The name in Latin script. */
  @Property({ nullable: true })
  nameEn?: string;

  @Property({ type: 'text', nullable: true })
  address?: string;

  @Property({ nullable: true })
  website?: string;

  @Property({ type: 'smallint', nullable: true })
  stars?: number;

  @Property({ type: 'double', nullable: true })
  latitude?: number;

  @Property({ type: 'double', nullable: true })
  longitude?: number;

  @Property({ nullable: true })
  @Unique()
  namadCode?: string;

  @Property({ nullable: true })
  @Unique()
  namadRowId?: string;

  @Property({ type: 'json', nullable: true })
  namadOfficial?: NamadOfficial;

  @Property({ type: 'json', nullable: true })
  pinEvidence?: HotelPinEvidence;
}
