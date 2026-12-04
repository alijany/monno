import { Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { HotelAliasSource } from './hotel.constants';
import { HotelEntity } from './hotel.entity';

/**
 * One spelling a hotel can be found by. The hotel's own names are indexed here
 * too (`source = name`), so search and the duplicate check read one table.
 * Two hotels sharing a `normalizedName` is allowed: that is two properties
 * with one name, not a data error.
 */
@Entity({ tableName: 'hotel_aliases' })
@Index({ properties: ['normalizedName'] })
export class HotelAliasEntity extends BaseEntity {
  @ManyToOne(() => HotelEntity, { deleteRule: 'cascade' })
  @Index()
  hotel: HotelEntity;

  /** Always produced by `normalizeHotelName`. */
  @Property()
  normalizedName: string;

  /** As the admin wrote it. */
  @Property()
  name: string;

  @Property({ length: 8 })
  language: 'fa' | 'en';

  @Enum({ items: () => HotelAliasSource })
  source: HotelAliasSource;
}
