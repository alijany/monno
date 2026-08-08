import { Entity, Index, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CountryEntity } from './country.entity';

/** A GeoNames admin1 division — state/province/ostan (docs/engine/e9-locations.md). */
@Entity({ tableName: 'location_provinces' })
export class ProvinceEntity extends BaseEntity {
  @Property()
  @Unique()
  geonameId: number;

  @ManyToOne(() => CountryEntity)
  @Index()
  country: CountryEntity;

  /** GeoNames admin1 code, e.g. "IR.07" — unique within a country. */
  @Property()
  code: string;

  @Property()
  nameEn: string;

  /** Populated by the alternate-names pass of the importer; null until then. */
  @Property({ nullable: true })
  @Index()
  nameFa?: string;
}
