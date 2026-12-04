import { Entity, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CityEntity } from 'src/locations/city.entity';
import type { NamadSnapshot } from './namad-import.schema';

@Entity({ tableName: 'namad_locality_mappings' })
export class NamadLocalityEntity extends BaseEntity {
  @Property({ length: 64 })
  @Unique()
  scopeKey: string;

  @ManyToOne(() => CityEntity, { nullable: true, deleteRule: 'set null' })
  city?: CityEntity;

  @Property({ type: 'json' })
  scope: Pick<NamadSnapshot, 'parent' | 'child'> & { code?: string };

  @Property({ type: 'text' })
  evidence: string;

  @Property({ nullable: true })
  reviewedBy?: number;
}
