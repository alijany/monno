import { Entity, Index, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CountryEntity } from './country.entity';
import { ProvinceEntity } from './province.entity';

/**
 * A GeoNames populated place, population ≥ 1000 (docs/engine/e9-locations.md).
 * `population` doubles as the typeahead search's relevance ranking — larger
 * places surface first for an ambiguous query ("teh" -> Tehran before smaller
 * matches).
 */
@Entity({ tableName: 'location_cities' })
export class CityEntity extends BaseEntity {
  @Property()
  @Unique()
  geonameId: number;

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
}
