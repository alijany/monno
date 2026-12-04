import { ArrayType, Entity, Enum, Index, Property } from '@mikro-orm/core';
import { AppLocale } from 'src/libs/i18n/i18n.constants';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { LocationSearchOutcome } from './locations.constants';

/**
 * One destination-box search session and how it ended (docs/engine/locations.md
 * §Search insights). Deliberately anonymous: no user, IP, session or agent is
 * stored, and only the normalized query, never the raw text.
 */
@Entity({ tableName: 'location_searches' })
@Index({ properties: ['created_at'] })
export class LocationSearchEntity extends BaseEntity {
  /** `normalizeLocationName(query)`; never empty. */
  @Property({ type: 'text' })
  normalizedQuery: string;

  /** The list as shown, in order: `city:12`, `country:3`. */
  @Property({ type: ArrayType, default: [] })
  results: string[] = [];

  @Enum({ items: () => LocationSearchOutcome })
  outcome: LocationSearchOutcome;

  /** 0-based position in `results`; set only on `picked`. */
  @Property({ nullable: true })
  pickedIndex?: number;

  @Property({ type: 'text' })
  locale: AppLocale;
}
