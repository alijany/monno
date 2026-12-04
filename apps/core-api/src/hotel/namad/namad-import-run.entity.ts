import { Entity, Index, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import type { NamadSnapshot } from './namad-import.schema';
import type { NamadImportRow } from './namad-import.types';

export type NamadRunStatus =
  | 'preview'
  | 'applying'
  | 'applied'
  | 'failed'
  | 'cancelled';

@Entity({ tableName: 'namad_import_runs' })
export class NamadImportRunEntity extends BaseEntity {
  @Property()
  @Index()
  status: NamadRunStatus;

  @Property({ type: 'json' })
  snapshot: NamadSnapshot;

  @Property({ type: 'json' })
  rows: NamadImportRow[];

  @Property({ default: 0 })
  attempt = 0;

  @Property({ nullable: true })
  requestedBy?: number;

  @Property({ nullable: true })
  @Index()
  downloadId?: number;

  @Property({ type: 'timestamp', nullable: true })
  startedAt?: Date | null;

  @Property({ type: 'timestamp', nullable: true })
  finishedAt?: Date | null;

  @Property({ nullable: true })
  failure?: 'apply_failed' | null;
}
