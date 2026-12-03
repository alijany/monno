import { randomUUID } from 'crypto';
import { mkdir, readdir, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  EntityData,
  LockMode,
  MikroORM,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { InjectQueue } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Queue } from 'bull';
import { CodedConflictException } from 'src/libs/error/error.exception.coded';
import {
  EMPTY_IMPORT_COUNTS,
  LocationImportCounts,
  LocationImportRunEntity,
} from './location-import-run.entity';
import {
  ACTIVE_LOCATION_IMPORT_STATUSES,
  LOCATION_IMPORT_DEADLINE_MS,
  LOCATION_IMPORT_LEASE_MS,
  LOCATION_IMPORT_LEASE_RENEW_MS,
  LOCATION_IMPORT_QUEUE_LIMIT_MS,
  LOCATION_IMPORTS_QUEUE,
  LocationImportFailure,
  LocationImportStage,
  LocationImportStatus,
  LocationImportTrigger,
} from './locations.constants';
import {
  importGeonames,
  LocationImportError,
} from './locations.geonames.importer';

export interface LocationImportPayload {
  runId: number;
}

export interface LocationImportRequest {
  trigger: LocationImportTrigger;
  countryIso2?: string;
  requestedById?: number;
}

export interface LocationImportClaim {
  run: LocationImportRunEntity;
  /** False when `run` was already holding the catalogue. */
  created: boolean;
}

/** How long Redis may take to accept a job before the run counts as undispatched. */
const QUEUE_ADD_TIMEOUT_MS = 5_000;

/**
 * Owns GeoNames import runs: the claim on the catalogue, the worker's lease,
 * and what becomes of a run whose worker disappeared (docs/engine/locations.md
 * §Import pipeline). Follows the crawl-run lifecycle, minus re-dispatch: an
 * import is idempotent, so a run that stops is marked failed and retried by an
 * administrator.
 *
 * Runs outside HTTP too (worker, cron, CLI), so it works on its own forks.
 */
@Injectable()
export class LocationImportService {
  private readonly logger = new Logger(LocationImportService.name);

  constructor(
    private readonly orm: MikroORM,
    @InjectQueue(LOCATION_IMPORTS_QUEUE)
    private readonly queue: Queue<LocationImportPayload>,
  ) {}

  /** The newest runs, for the dashboard's history. */
  recent(limit: number): Promise<LocationImportRunEntity[]> {
    return this.fork().find(
      LocationImportRunEntity,
      {},
      { orderBy: { id: 'DESC' }, limit, populate: ['requestedBy'] },
    );
  }

  /**
   * Claim the catalogue, or return the run that already holds it. The unique
   * index decides a race; looking first keeps an ordinary second request from
   * waiting on it, since the insert blocks while the active run is writing.
   */
  async claim(request: LocationImportRequest): Promise<LocationImportClaim> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const active = await this.fork().findOne(
        LocationImportRunEntity,
        { status: { $in: ACTIVE_LOCATION_IMPORT_STATUSES } },
        { populate: ['requestedBy'] },
      );
      if (active) return { run: active, created: false };

      const em = this.fork();
      const run = em.create(LocationImportRunEntity, {
        trigger: request.trigger,
        countryIso2: request.countryIso2,
        requestedBy: request.requestedById,
        status: LocationImportStatus.QUEUED,
        counts: { ...EMPTY_IMPORT_COUNTS },
      });
      try {
        await em.persistAndFlush(run);
        return { run: await this.reload(run.id), created: true };
      } catch (err) {
        if (!(err instanceof UniqueConstraintViolationException)) throw err;
      }
    }
    throw new CodedConflictException(
      'location.import.claim_contended',
      'Another import is starting; try again.',
    );
  }

  /** Dashboard entry point: claim, then hand the run to the worker. */
  async enqueue(request: LocationImportRequest): Promise<LocationImportClaim> {
    const claim = await this.claim(request);
    if (!claim.created) return claim;

    const runId = claim.run.id;
    let timer: NodeJS.Timeout;
    try {
      // ioredis queues commands while disconnected, so a Redis outage would
      // otherwise hang the request rather than fail it.
      await Promise.race([
        this.queue.add(
          { runId },
          {
            jobId: `location-import-${runId}`,
            attempts: 1,
            removeOnComplete: 20,
            removeOnFail: 20,
          },
        ),
        new Promise((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error('queue add timed out')),
            QUEUE_ADD_TIMEOUT_MS,
          );
        }),
      ]);
    } catch (err) {
      this.logger.error(
        `Location import ${runId} was not queued: ${(err as Error).message}`,
      );
      // Conditional: a job that did arrive may have started the run already.
      await this.fork().nativeUpdate(
        LocationImportRunEntity,
        { id: runId, status: LocationImportStatus.QUEUED },
        {
          status: LocationImportStatus.FAILED,
          failure: LocationImportFailure.DISPATCH_FAILED,
          finishedAt: new Date(),
        },
      );
    } finally {
      clearTimeout(timer);
    }
    return { run: await this.reload(runId), created: true };
  }

  /**
   * Do the import of a claimed run and record its outcome. Does nothing for a
   * run that is no longer queued — a second delivery, or one already failed.
   */
  async execute(
    runId: number,
    onStage?: (stage: LocationImportStage) => void,
  ): Promise<LocationImportRunEntity> {
    const leaseToken = randomUUID();
    const started = await this.fork().nativeUpdate(
      LocationImportRunEntity,
      { id: runId, status: LocationImportStatus.QUEUED },
      {
        status: LocationImportStatus.RUNNING,
        startedAt: new Date(),
        leaseToken,
        leaseExpiresAt: leaseDeadline(),
      },
    );
    if (!started) {
      this.logger.warn(`Location import ${runId} is not startable; skipping.`);
      return this.reload(runId);
    }

    const owned = {
      id: runId,
      status: LocationImportStatus.RUNNING,
      leaseToken,
    };
    const abort = new AbortController();
    const stop = (reason: LocationImportFailure) =>
      abort.abort(
        new LocationImportError(reason, `Location import ${runId} ${reason}`),
      );

    /** A write renews the lease itself, and holds the row a renewal needs. */
    let busy = false;
    const renewal = setInterval(() => {
      if (busy) return;
      this.fork()
        .nativeUpdate(LocationImportRunEntity, owned, {
          leaseExpiresAt: leaseDeadline(),
        })
        .then((renewed) => {
          if (!renewed) stop(LocationImportFailure.INTERRUPTED);
        })
        // Not a lost lease yet: the next tick, or the next write, decides.
        .catch((err: Error) =>
          this.logger.warn(
            `Location import ${runId} lease renewal failed: ${err.message}`,
          ),
        );
    }, LOCATION_IMPORT_LEASE_RENEW_MS);
    const deadline = setTimeout(
      () => stop(LocationImportFailure.TIMED_OUT),
      LOCATION_IMPORT_DEADLINE_MS,
    );

    /** One transaction that holds the run's row, so it cannot be taken mid-write. */
    const fenced = async (
      progress: EntityData<LocationImportRunEntity>,
      work?: (tx: SqlEntityManager) => Promise<void>,
    ) => {
      abort.signal.throwIfAborted();
      busy = true;
      try {
        await this.fork().transactional(async (tx) => {
          const held = await tx.nativeUpdate(LocationImportRunEntity, owned, {
            ...progress,
            leaseExpiresAt: leaseDeadline(),
          });
          if (!held) {
            stop(LocationImportFailure.INTERRUPTED);
            abort.signal.throwIfAborted();
          }
          await work?.(tx as SqlEntityManager);
        });
      } finally {
        busy = false;
      }
    };

    const downloadDir = join(tmpdir(), `${this.downloadPrefix()}${runId}`);
    let counts: LocationImportCounts = { ...EMPTY_IMPORT_COUNTS };
    let outcome: EntityData<LocationImportRunEntity>;
    try {
      const { countryIso2 } = await this.reload(runId);
      // Holding the claim means no other run is downloading for this database.
      await this.removeDownloads();
      await mkdir(downloadDir, { recursive: true });
      await importGeonames({
        countryIso2,
        downloadDir,
        signal: abort.signal,
        enter: async (stage) => {
          onStage?.(stage);
          await fenced({ stage });
        },
        write: async (written, work) => {
          const next = { ...counts };
          for (const [key, rows] of Object.entries(written)) {
            next[key as keyof LocationImportCounts] += rows;
          }
          await fenced({ counts: next }, work);
          counts = next;
        },
      });
      outcome = { status: LocationImportStatus.SUCCEEDED };
    } catch (err) {
      this.logger.error(
        `Location import ${runId} failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
      outcome = {
        status: LocationImportStatus.FAILED,
        failure:
          err instanceof LocationImportError
            ? err.reason
            : LocationImportFailure.ERROR,
      };
    } finally {
      clearInterval(renewal);
      clearTimeout(deadline);
      await this.removeDirectory(downloadDir);
    }

    // Only while still the owner: a reaped run keeps the reaper's verdict.
    await this.fork().nativeUpdate(LocationImportRunEntity, owned, {
      ...outcome,
      finishedAt: new Date(),
      leaseToken: null,
      leaseExpiresAt: null,
    });
    return this.reload(runId);
  }

  /**
   * Release the catalogue from runs nobody is working on, so an administrator
   * can retry them. Not run at bootstrap: a run queued while the API was down
   * gets the first minute to be picked up. Skips a row a worker has locked for
   * a write — that worker is alive.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async reapAbandoned(): Promise<void> {
    const now = new Date();
    const queueLimit = new Date(now.getTime() - LOCATION_IMPORT_QUEUE_LIMIT_MS);
    const reaped = await this.fork().transactional(async (tx) => {
      const runs = await tx.find(
        LocationImportRunEntity,
        {
          $or: [
            {
              status: LocationImportStatus.RUNNING,
              leaseExpiresAt: { $lt: now },
            },
            {
              status: LocationImportStatus.QUEUED,
              created_at: { $lt: queueLimit },
            },
          ],
        },
        { lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE },
      );
      for (const run of runs) {
        run.failure =
          run.status === LocationImportStatus.RUNNING
            ? LocationImportFailure.INTERRUPTED
            : LocationImportFailure.DISPATCH_FAILED;
        run.status = LocationImportStatus.FAILED;
        run.finishedAt = now;
        run.leaseToken = null;
        run.leaseExpiresAt = null;
      }
      return runs;
    });
    if (!reaped.length) return;

    for (const run of reaped) {
      this.logger.warn(`Location import ${run.id} released: ${run.failure}.`);
    }
    await this.removeDownloads();
  }

  private fork(): SqlEntityManager {
    return this.orm.em.fork() as SqlEntityManager;
  }

  private reload(id: number): Promise<LocationImportRunEntity> {
    return this.fork().findOneOrFail(
      LocationImportRunEntity,
      { id },
      { populate: ['requestedBy'] },
    );
  }

  /** Per database, so two deployments on one host never clean up each other. */
  private downloadPrefix(): string {
    const database = ['host', 'port', 'dbName']
      .map((key) => this.orm.config.get(key as 'dbName'))
      .join('-')
      .replace(/[^\w-]/g, '_');
    return `geonames-${database}-`;
  }

  private async removeDownloads(): Promise<void> {
    const prefix = this.downloadPrefix();
    for (const name of await readdir(tmpdir())) {
      if (name.startsWith(prefix)) {
        await this.removeDirectory(join(tmpdir(), name));
      }
    }
  }

  /** Leftover files are retried by the next run; they never fail this one. */
  private async removeDirectory(path: string): Promise<void> {
    await rm(path, { recursive: true, force: true }).catch((err: Error) =>
      this.logger.warn(`Could not remove ${path}: ${err.message}`),
    );
  }
}

function leaseDeadline(): Date {
  return new Date(Date.now() + LOCATION_IMPORT_LEASE_MS);
}
