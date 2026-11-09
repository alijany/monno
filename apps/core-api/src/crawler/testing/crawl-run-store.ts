import {
  EntityManager,
  LockMode,
  MikroORM,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { CrawlJobStatus, LIVE_CRAWL_JOB_STATUSES } from '../crawler.constants';
import { CrawlJobEntity } from '../jobs/crawl-job.entity';
import { CrawlScheduleEntity } from '../scheduling/crawl-schedule.entity';
import { CrawlTargetEntity } from '../targets/crawl-target.entity';

/**
 * An in-memory stand-in for the two crawler tables, for lifecycle tests. It
 * enforces the constraints the lifecycle depends on — one live run per
 * target, one run per schedule occurrence — and the row locks a commit and
 * the reconciler take, and interprets the conditional updates literally, so a
 * test asserts what the service asked the database, not what it hoped for.
 * Test-only; nothing in the application imports it.
 */

type Row = Record<string, any>;
type Where = Record<string, any>;

export class CrawlRunStore {
  readonly jobs: CrawlJobEntity[] = [];
  readonly schedules: CrawlScheduleEntity[] = [];
  readonly targets: CrawlTargetEntity[] = [];
  /** Run ids a transaction currently holds `FOR UPDATE`. */
  readonly locked = new Set<number>();
  private nextId = 1;

  readonly em: EntityManager = this.manager();
  readonly orm: MikroORM = Object.assign(Object.create(MikroORM.prototype), {
    em: this.em,
  });

  repository<T>(entity: new () => T) {
    const em = this.em as any;
    return {
      findOne: (where: Where, opts?: Row) => em.findOne(entity, where, opts),
      findOneOrFail: async (where: Where, opts?: Row) => {
        const row = await em.findOne(entity, where, opts);
        if (!row) throw new Error(`${entity.name} not found`);
        return row;
      },
      find: (where: Where, opts?: Row) => em.find(entity, where, opts),
      findAndCount: async (where: Where, opts?: Row) => {
        const rows = await em.find(entity, where, opts);
        return [rows, rows.length];
      },
      create: (data: Row) => em.create(entity, data),
      getEntityManager: () => this.em,
    };
  }

  /** Insert a row directly, as earlier state. */
  seedJob(
    data: Omit<Partial<CrawlJobEntity>, 'target'> & { target: { id: number } },
  ): CrawlJobEntity {
    const job = Object.assign(new CrawlJobEntity(), {
      id: this.nextId++,
      created_at: new Date(),
      ...data,
    }) as CrawlJobEntity;
    this.jobs.push(job);
    return job;
  }

  seedSchedule(data: Partial<CrawlScheduleEntity>): CrawlScheduleEntity {
    const schedule = Object.assign(new CrawlScheduleEntity(), {
      id: this.nextId++,
      ...data,
    }) as CrawlScheduleEntity;
    this.schedules.push(schedule);
    return schedule;
  }

  job(id: number): CrawlJobEntity {
    return this.jobs.find((job) => job.id === id)!;
  }

  private table(entity: unknown): Row[] {
    if (entity === CrawlJobEntity) return this.jobs;
    if (entity === CrawlScheduleEntity) return this.schedules;
    if (entity === CrawlTargetEntity) return this.targets;
    throw new Error(`No table for ${String(entity)}`);
  }

  private manager(heldLocks?: Set<number>): EntityManager {
    const find = (entity: unknown, where: Where, opts: Row = {}) => {
      let rows = this.table(entity).filter((row) => matches(row, where));
      if (opts.lockMode === LockMode.PESSIMISTIC_PARTIAL_WRITE) {
        rows = rows.filter((row) => !this.locked.has(row.id));
      }
      if (opts.lockMode === LockMode.PESSIMISTIC_WRITE) {
        for (const row of rows) {
          this.locked.add(row.id);
          heldLocks?.add(row.id);
        }
      }
      return rows;
    };
    const em: Row = Object.assign(Object.create(EntityManager.prototype), {
      name: 'default',
      find: async (entity: unknown, where: Where, opts?: Row) =>
        find(entity, where, opts),
      findOne: async (entity: unknown, where: Where, opts?: Row) =>
        find(entity, where, opts)[0] ?? null,
      nativeUpdate: async (entity: unknown, where: Where, data: Row) => {
        const rows = this.table(entity).filter((row) => matches(row, where));
        for (const row of rows) Object.assign(row, normalize(data));
        return rows.length;
      },
      create: (entity: new () => Row, data: Row) => {
        const row = Object.assign(new entity(), normalize(data));
        if (typeof data.target === 'number') row.target = { id: data.target };
        return row;
      },
      persistAndFlush: async (row: Row) => {
        if (row.id) return;
        this.insert(row);
      },
      persist: () => em,
      flush: async () => undefined,
      fork: () => em,
      getContext: () => em,
      transactional: async (cb: (tx: EntityManager) => Promise<unknown>) => {
        const held = new Set<number>();
        try {
          return await cb(this.manager(held));
        } finally {
          for (const id of held) this.locked.delete(id);
        }
      },
    });
    return em as unknown as EntityManager;
  }

  private insert(row: Row): void {
    if (row instanceof CrawlJobEntity) {
      const live = (status: CrawlJobStatus) =>
        (LIVE_CRAWL_JOB_STATUSES as readonly CrawlJobStatus[]).includes(status);
      const clash = this.jobs.some(
        (job) =>
          (live(job.status) &&
            live(row.status) &&
            job.target.id === row.target.id) ||
          (row.scheduleId != null &&
            job.scheduleId === row.scheduleId &&
            job.scheduledFor?.getTime() === row.scheduledFor?.getTime()),
      );
      if (clash) {
        throw new UniqueConstraintViolationException(new Error('duplicate'));
      }
      row.id = this.nextId++;
      row.created_at = new Date();
      this.jobs.push(row as CrawlJobEntity);
      return;
    }
    row.id = this.nextId++;
    this.schedules.push(row as CrawlScheduleEntity);
  }
}

/** `null` in an update means "clear", as SQL NULL does. */
function normalize(data: Row): Row {
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      value === null ? undefined : value,
    ]),
  );
}

function matches(row: Row, where: Where): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === '$or') {
      return (condition as Where[]).some((branch) => matches(row, branch));
    }
    let value = row[key];
    if (key === 'target') value = row.target?.id;
    return satisfies(value, condition);
  });
}

function satisfies(value: unknown, condition: unknown): boolean {
  const comparable = (v: unknown) => (v instanceof Date ? v.getTime() : v);
  if (condition === null) return value == null;
  if (
    condition &&
    typeof condition === 'object' &&
    !(condition instanceof Date)
  ) {
    return Object.entries(condition).every(([op, operand]) => {
      const v = comparable(value) as any;
      const o = comparable(operand) as any;
      switch (op) {
        case '$in':
          return (operand as unknown[]).includes(value);
        case '$ne':
          return v !== o;
        case '$gt':
          return v != null && v > o;
        case '$lt':
          return v != null && v < o;
        case '$lte':
          return v != null && v <= o;
        default:
          throw new Error(`Unsupported operator ${op}`);
      }
    });
  }
  return comparable(value) === comparable(condition);
}
