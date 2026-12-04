import {
  ArrayType,
  Check,
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CountryEntity } from './country.entity';
import {
  CityOverridableField,
  SEARCH_PRIORITY_MAX,
  SEARCH_PRIORITY_MIN,
} from './locations.constants';
import { ProvinceEntity } from './province.entity';

/**
 * A city: either a GeoNames populated place, population ≥ 1000, or one an
 * administrator added by hand (docs/engine/locations.md).
 * `population` doubles as the typeahead search's relevance ranking — larger
 * places surface first for an ambiguous query ("teh" -> Tehran before smaller
 * matches).
 *
 * Exactly one of `geonameId` / `manualKey` is set. Both are permanent: they are
 * what a tour fingerprint hashes, so neither is ever reassigned.
 */
@Entity({ tableName: 'location_cities' })
@Check({
  name: 'location_cities_identity_check',
  expression: 'num_nonnulls(geoname_id, manual_key) = 1',
})
@Check({
  name: 'location_cities_search_priority_check',
  expression: `search_priority >= ${SEARCH_PRIORITY_MIN} AND search_priority <= ${SEARCH_PRIORITY_MAX}`,
})
export class CityEntity extends BaseEntity {
  /** GeoNames' own id; null for a manually added city. */
  @Property({ nullable: true })
  @Unique()
  geonameId?: number;

  /** The stable identity of a manually added city; null for an imported one. */
  @Property({ type: 'uuid', nullable: true })
  @Unique()
  manualKey?: string;

  /**
   * Fields of an imported city an administrator has set. The importer leaves
   * these alone and keeps refreshing the rest. Always empty on a manual city,
   * which no import touches.
   */
  @Property({ type: ArrayType, default: [] })
  overriddenFields: CityOverridableField[] = [];

  @ManyToOne(() => CountryEntity)
  @Index()
  country: CountryEntity;

  /** Null for the small number of places GeoNames assigns no admin1 to. */
  @ManyToOne(() => ProvinceEntity, { nullable: true })
  province?: ProvinceEntity;

  @Property()
  @Index()
  nameEn: string;

  /** Populated by the alternate-names pass of the importer; null until then. */
  @Property({ nullable: true })
  @Index()
  nameFa?: string;

  @Property({ type: 'float' })
  latitude: number;

  @Property({ type: 'float' })
  longitude: number;

  @Property()
  population: number = 0;

  @Property({ nullable: true })
  timezone?: string;

  /**
   * An administrator's nudge in the destination box's suggestions,
   * {@link SEARCH_PRIORITY_MIN}…{@link SEARCH_PRIORITY_MAX}. Not GeoNames data:
   * imports never write it, and setting it is not an override.
   */
  @Property({ default: 0 })
  searchPriority: number = 0;
}
