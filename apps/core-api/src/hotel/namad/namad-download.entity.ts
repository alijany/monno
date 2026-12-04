import { Entity, Index, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import type { NamadFilters, NamadScopeQuery } from './namad-source';

type DownloadStatus = 'running' | 'completed' | 'failed';

@Entity({ tableName: 'namad_downloads' })
export class NamadDownloadEntity extends BaseEntity {
  @Property()
  @Index()
  status: DownloadStatus = 'running';

  @Property({ type: 'json' })
  filters: NamadFilters;

  @Property({ type: 'json', nullable: true })
  remaining?: NamadScopeQuery[];

  @Property({ type: 'json' })
  failedScopes: NamadScopeQuery[] = [];

  @Property({ default: 0 })
  checked = 0;

  @Property({ default: 0 })
  found = 0;

  @Property()
  requestedBy: number;
}
