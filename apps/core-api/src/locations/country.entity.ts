import { Entity, Index, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';

/**
 * A GeoNames country (docs/engine/e9-locations.md). `geonameId` is the natural
 * key from the source data — re-running the importer upserts by it, it never
 * appends duplicate rows.
 */
@Entity({ tableName: 'location_countries' })
export class CountryEntity extends BaseEntity {
  @Property()
  @Unique()
  geonameId: number;

  @Property({ length: 2 })
  @Unique()
  @Index()
  iso2: string;

  @Property({ length: 3, nullable: true })
  iso3?: string;

  @Property()
  nameEn: string;

  /** Populated by the alternate-names pass of the importer; null until then. */
  @Property({ nullable: true })
  @Index()
  nameFa?: string;

  @Property({ nullable: true })
  continent?: string;

  @Property({ nullable: true })
  capital?: string;
}
