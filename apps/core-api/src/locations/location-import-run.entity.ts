import { Entity, Enum, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import {
  LocationImportFailure,
  LocationImportStage,
  LocationImportStatus,
  LocationImportTrigger,
} from './locations.constants';

/** Rows this run has written so far. */
export interface LocationImportCounts {
  countries: number;
  provinces: number;
  cities: number;
  aliases: number;
}

export const EMPTY_IMPORT_COUNTS: LocationImportCounts = {
  countries: 0,
  provinces: 0,
  cities: 0,
  aliases: 0,
};

/**
 * One GeoNames import, from the dashboard or the CLI (docs/engine/locations.md
 * §Import pipeline). The row is also the claim on the catalogue: the partial
 * unique index admits a single active run, whichever entry point made it.
 */
@Entity({ tableName: 'location_import_runs' })
@Unique({
  name: 'location_import_runs_active_unique',
  expression:
    'create unique index "location_import_runs_active_unique" on "location_import_runs" ((true)) where "status" in (\'queued\', \'running\')',
})
export class LocationImportRunEntity extends BaseEntity {
  @Enum({ items: () => LocationImportTrigger })
  trigger: LocationImportTrigger;

  /** Null for a CLI run, or when the account was deleted since. */
  @ManyToOne(() => UserEntity, { nullable: true, deleteRule: 'set null' })
  requestedBy?: UserEntity;

  /** Null imports every country. */
  @Property({ length: 2, nullable: true })
  countryIso2?: string;

  @Enum({
    items: () => LocationImportStatus,
    default: LocationImportStatus.QUEUED,
  })
  status: LocationImportStatus = LocationImportStatus.QUEUED;

  @Enum({ items: () => LocationImportStage, nullable: true })
  stage?: LocationImportStage;

  @Property({ type: 'json' })
  counts: LocationImportCounts = { ...EMPTY_IMPORT_COUNTS };

  @Enum({ items: () => LocationImportFailure, nullable: true })
  failure?: LocationImportFailure;

  /**
   * The worker's fence: every write of the import re-checks it in the same
   * transaction, so a worker whose run was taken away cannot keep writing.
   */
  @Property({ nullable: true, hidden: true })
  leaseToken?: string;

  @Property({ type: 'timestamp', nullable: true })
  leaseExpiresAt?: Date;

  @Property({ type: 'timestamp', nullable: true })
  startedAt?: Date;

  @Property({ type: 'timestamp', nullable: true })
  finishedAt?: Date;
}
