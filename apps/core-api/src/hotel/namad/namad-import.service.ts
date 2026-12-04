import { LockMode, MikroORM } from '@mikro-orm/core';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { lockHotelCatalog, syncAliases } from '../hotel-admin.service';
import { HotelAdminField, HotelOrigin, HotelStatus } from '../hotel.constants';
import { HotelEntity } from '../hotel.entity';
import type { NamadDownloadEntity } from './namad-download.entity';
import { NamadImportRunEntity } from './namad-import-run.entity';
import { NamadImportPlanner, NamadRowPlan } from './namad-import.planner';
import { NamadReviewRequest, NamadSnapshot } from './namad-import.schema';
import { isEligible, namadCounts } from './namad-import.types';
import { NamadLocalityEntity } from './namad-locality.entity';

@Injectable()
export class NamadImportService {
  private readonly logger = new Logger(NamadImportService.name);
  private processing = false;

  constructor(
    private readonly orm: MikroORM,
    private readonly planner: NamadImportPlanner,
  ) {}

  async preview(snapshot: NamadSnapshot) {
    const rows = (await this.planner.plan(this.fork(), snapshot)).map(
      ({ result }) => result,
    );
    return { snapshot, rows, counts: namadCounts(rows) };
  }

  async create(snapshot: NamadSnapshot, requestedBy: number) {
    const { rows } = await this.preview(snapshot);
    const em = this.fork();
    const run = em.create(NamadImportRunEntity, {
      snapshot,
      rows,
      status: 'preview',
      requestedBy,
    });
    await em.persistAndFlush(run);
    return runDetail(run);
  }

  async createAutomatic(
    em: SqlEntityManager,
    snapshot: NamadSnapshot,
    download: NamadDownloadEntity,
  ) {
    const rows = (await this.planner.plan(em, snapshot)).map(
      ({ result }) => result,
    );
    const run = em.create(NamadImportRunEntity, {
      snapshot,
      rows,
      status: rows.some(isEligible) ? 'applying' : 'applied',
      attempt: 1,
      startedAt: new Date(),
      requestedBy: download.requestedBy,
      downloadId: download.id,
    });
    if (run.status === 'applied') run.finishedAt = new Date();
    await em.persistAndFlush(run);
    return run.status === 'applying' ? run : undefined;
  }

  async downloadRuns(downloadId: number, before?: number) {
    const runs = await this.fork().find(
      NamadImportRunEntity,
      { downloadId, ...(before !== undefined && { id: { $lt: before } }) },
      { limit: 21, orderBy: { id: 'DESC' } },
    );
    const items = runs.slice(0, 20).map(runSummary);
    return { items, next: runs.length > 20 ? items.at(-1)?.id : undefined };
  }

  async recent() {
    const runs = await this.fork().find(
      NamadImportRunEntity,
      { downloadId: null },
      { limit: 30, orderBy: { id: 'DESC' } },
    );
    return runs.map(runSummary);
  }

  async get(id: number) {
    return runDetail(await this.load(this.fork(), id));
  }

  async review(
    id: number,
    index: number,
    input: NamadReviewRequest,
    reviewedBy: number,
  ) {
    const { revision, ...review } = input;
    return this.fork().transactional(async (tx) => {
      const run = await this.load(tx, id, true);
      this.assertEditable(run);
      const row = run.rows[index];
      if (!row || row.category === 'invalid' || row.appliedHotelId) {
        throw new CodedBadRequestException(
          'hotel.namad.row_unreviewable',
          'This row cannot be reviewed.',
        );
      }
      if (row.revision !== revision) {
        throw new CodedConflictException(
          'hotel.namad.stale_review',
          'Reload the row before reviewing it.',
        );
      }
      const current = (await this.planner.plan(tx, run.snapshot, run.rows))[
        index
      ].result;
      if (current.revision !== revision) {
        run.rows = run.rows.map((item, i) =>
          i === index ? concurrent(current) : item,
        );
      } else {
        const decisions = run.rows.map((item, i) =>
          i === index
            ? {
                ...item,
                decision: {
                  ...review,
                  reviewedBy,
                  reviewedAt: new Date().toISOString(),
                },
              }
            : item,
        );
        const planned = await this.planner.plan(tx, run.snapshot, decisions);
        run.rows = run.rows.map((item, i) =>
          i === index ? planned[i].result : item,
        );
      }
      await tx.flush();
      return runDetail(run);
    });
  }

  async cancel(id: number) {
    return this.fork().transactional(async (tx) => {
      const run = await this.load(tx, id, true);
      if (run.status === 'cancelled') return runDetail(run);
      if (run.status !== 'preview') throw runLocked();
      run.status = 'cancelled';
      run.finishedAt = new Date();
      await tx.flush();
      return runDetail(run);
    });
  }

  async confirm(id: number, retry = false) {
    return this.fork().transactional(async (tx) => {
      const run = await this.load(tx, id, true);
      if (run.status === 'applying') return runDetail(run);
      this.assertEditable(run);
      if (retry && run.status !== 'failed') return runDetail(run);
      if (!retry && run.status === 'failed') throw runLocked();
      if (run.status === 'applied' && !run.rows.some(isEligible))
        return runDetail(run);
      run.status = 'applying';
      run.attempt++;
      run.startedAt = new Date();
      run.finishedAt = null;
      run.failure = null;
      await tx.flush();
      return runDetail(run);
    });
  }

  // The committed applying row is the work queue. A restart releases its database
  // locks, and the next tick can replay the same atomic batch.
  @Cron(CronExpression.EVERY_10_SECONDS)
  async processNext() {
    if (this.processing) return;
    this.processing = true;
    try {
      const run = await this.fork().findOne(
        NamadImportRunEntity,
        { status: 'applying' },
        {
          orderBy: { startedAt: 'ASC', id: 'ASC' },
        },
      );
      if (run) await this.execute(run.id, run.attempt);
    } finally {
      this.processing = false;
    }
  }

  async execute(id: number, attempt: number) {
    try {
      await this.fork().transactional(async (tx) => {
        const run = await this.load(tx, id, true);
        if (run.status !== 'applying' || run.attempt !== attempt) return;
        if (run.rows.some(isEligible)) {
          await tx.execute("SET LOCAL lock_timeout = '5s'");
          await lockHotelCatalog(tx);
          // Revalidation must see a stable reference catalog until the hotel IDs commit.
          await tx.execute(
            'LOCK TABLE location_cities, location_provinces, location_aliases IN SHARE MODE',
          );
          await this.apply(tx, run);
        }
        run.status = 'applied';
        run.finishedAt = new Date();
        await tx.flush();
      });
    } catch (error) {
      this.logger.error(`Namad import ${id} attempt ${attempt} failed`, error);
      const finishedAt = new Date();
      await this.fork().nativeUpdate(
        NamadImportRunEntity,
        { id, attempt, status: 'applying' },
        {
          status: 'failed',
          failure: 'apply_failed',
          finishedAt,
          updated_at: finishedAt,
        },
      );
    }
    return this.get(id);
  }

  private async apply(tx: SqlEntityManager, run: NamadImportRunEntity) {
    const plans = await this.planner.plan(tx, run.snapshot, run.rows);
    const results = [...run.rows];
    for (const [index, plan] of plans.entries()) {
      const reviewed = run.rows[index];
      if (!isEligible(reviewed)) continue;
      if (
        !isEligible(plan.result) ||
        reviewed.revision !== plan.result.revision
      ) {
        results[index] = concurrent(plan.result);
        continue;
      }
      results[index] = {
        ...plan.result,
        appliedHotelId: await this.applyRow(tx, plan),
      };
    }
    run.rows = results;
  }

  private async applyRow(tx: SqlEntityManager, plan: NamadRowPlan) {
    const { result, city, values, scopeKey, pinRejected } = plan;
    const { decision, official } = result;
    const mapping =
      decision?.cityId &&
      (plan.mapping ?? (await tx.findOne(NamadLocalityEntity, { scopeKey })));
    if (decision?.cityId && (!mapping || mapping.city?.id !== city.id)) {
      const fields = {
        scopeKey,
        city,
        scope: {
          parent: official.parent,
          child: official.child,
          code: official.child.level === 'county' ? result.code : undefined,
        },
        evidence: decision.localityEvidence,
        reviewedBy: decision.reviewedBy,
      };
      if (mapping) tx.assign(mapping, fields);
      else tx.create(NamadLocalityEntity, fields, { persist: true });
    }

    const hotel =
      plan.hotel ??
      tx.create(
        HotelEntity,
        {
          name: values.name,
          city,
          origin: HotelOrigin.NAMAD,
          status: HotelStatus.APPROVED,
          adminFields: [],
        },
        { persist: true },
      );
    const protectedFields = new Set(hotel.adminFields);
    if (!protectedFields.has('city')) hotel.city = city;
    const previousNames = [hotel.name, hotel.nameFa, hotel.nameEn];
    for (const field of Object.keys(values) as (keyof typeof values &
      HotelAdminField)[]) {
      if (values[field] != null && !protectedFields.has(field)) {
        tx.assign(hotel, { [field]: values[field] });
      }
    }
    if (!protectedFields.has('location') && result.point) {
      hotel.latitude = result.point.latitude;
      hotel.longitude = result.point.longitude;
      hotel.pinEvidence = result.pinEvidence;
    }
    hotel.namadCode = result.code;
    hotel.namadRowId = result.sourceRowId;
    hotel.namadOfficial = { ...official, pinRejected };
    await tx.flush();
    if (
      !plan.hotel ||
      [hotel.name, hotel.nameFa, hotel.nameEn].some(
        (name, i) => name !== previousNames[i],
      )
    ) {
      await syncAliases(tx, hotel);
    }
    return hotel.id;
  }

  private assertEditable(run: NamadImportRunEntity) {
    if (run.status === 'applying' || run.status === 'cancelled')
      throw runLocked();
  }

  private async load(em: SqlEntityManager, id: number, lock = false) {
    const run = await em.findOne(
      NamadImportRunEntity,
      { id },
      {
        lockMode: lock ? LockMode.PESSIMISTIC_WRITE : undefined,
      },
    );
    if (!run)
      throw new CodedNotFoundException(
        'hotel.namad.run_not_found',
        'Namad import run not found.',
      );
    return run;
  }

  private fork() {
    return this.orm.em.fork() as SqlEntityManager;
  }
}

function concurrent(row: NamadImportRunEntity['rows'][number]) {
  return {
    ...row,
    category: 'pending' as const,
    reasons: [...new Set(['concurrent_change', ...row.reasons])],
  };
}

function runSummary(run: NamadImportRunEntity) {
  const { rows, snapshot, id, status, attempt, requestedBy, failure } = run;
  return {
    id,
    status,
    attempt,
    requestedBy,
    failure,
    parent: snapshot.parent,
    child: snapshot.child,
    observedAt: snapshot.observedAt,
    counts: namadCounts(rows),
    createdAt: run.created_at,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  };
}

function runDetail(run: NamadImportRunEntity) {
  return { ...runSummary(run), snapshot: run.snapshot, rows: run.rows };
}

function runLocked() {
  return new CodedConflictException(
    'hotel.namad.run_locked',
    'This run cannot be changed in its current state.',
  );
}
