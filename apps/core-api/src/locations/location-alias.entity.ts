import { Entity, Index, ManyToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CityEntity } from './city.entity';
import { CountryEntity } from './country.entity';

/**
 * One surface form a place can be written as, normalized for lookup
 * (docs/engine/tour-destination-resolution.md §3).
 *
 * Rows come from GeoNames' `alternateNamesV2` (fa/en only) plus each place's
 * canonical `nameEn`/`nameFa`. Historic names are deliberately excluded by the
 * importer — "Constantinople" resolving to Istanbul is a false-match source,
 * not a feature.
 *
 * Exactly one of `city`/`country` is set. Two rows sharing a `normalizedName`
 * but pointing at different places is what makes a lookup AMBIGUOUS — that is
 * the intended representation, not a data error (e.g. "عمان" is both Oman the
 * country and Amman the city).
 */
@Entity({ tableName: 'location_aliases' })
@Index({ properties: ['normalizedName'] })
export class LocationAliasEntity extends BaseEntity {
  /** Lookup key — always produced by `normalizeLocationName`. */
  @Property()
  normalizedName: string;

  /** The name as GeoNames spells it, kept for review/debugging. */
  @Property()
  name: string;

  /** ISO language of the alias (`fa` / `en`), for diagnosing bad matches. */
  @Property({ length: 8 })
  language: string;

  @ManyToOne(() => CityEntity, { nullable: true })
  city?: CityEntity;

  @ManyToOne(() => CountryEntity, { nullable: true })
  country?: CountryEntity;

  /** GeoNames' `isPreferredName` flag — the place's primary name in this language. */
  @Property()
  isPreferred: boolean = false;
}
