import { LockMode, MikroORM } from '@mikro-orm/core';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { NamadDownloadEntity } from './namad-download.entity';
import { NamadImportService } from './namad-import.service';
import type { NamadSnapshot } from './namad-import.schema';
import {
  captureNamadSnapshot,
  invalidFilters,
  NamadFilters,
  namadLocalities,
  namadRegions,
} from './namad-source';

@Injectable()
export class NamadDownloadService {
  private readonly logger = new Logger(NamadDownloadService.name);
  private processing = false;

  constructor(
    private readonly orm: MikroORM,
    private readonly imports: NamadImportService,
  ) {}

  async recent() {
    const jobs = await this.fork().find(
      NamadDownloadEntity,
      {},
      {
        limit: 20,
        orderBy: { id: 'DESC' },
      },
    );
    return jobs.map(summary);
  }

  async start(filters: NamadFilters, requestedBy: number) {
    return this.fork().transactional(async (tx) => {
      const active = await this.active(tx);
      if (active) {
        if (
          active.filters.regionId === filters.regionId &&
          active.filters.localityId === filters.localityId
        )
          return summary(active);
        throw alreadyRunning();
      }
      const job = tx.create(NamadDownloadEntity, { filters, requestedBy });
      await tx.persistAndFlush(job);
      return summary(job);
    });
  }

  async retry(id: number) {
    return this.fork().transactional(async (tx) => {
      const active = await this.active(tx);
      if (active) {
        if (active.id === id) return summary(active);
        throw alreadyRunning();
      }
      const job = await tx.findOne(
        NamadDownloadEntity,
        { id },
        {
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      if (!job)
        throw new CodedNotFoundException(
          'hotel.namad.run_not_found',
          'Namad import run not found.',
        );
      if (job.status === 'failed') {
        if (job.remaining) job.remaining = job.failedScopes;
        job.failedScopes = [];
        job.status = 'running';
      }
      await tx.flush();
      return summary(job);
    });
  }

  private async active(tx: SqlEntityManager) {
    await tx.execute('SELECT pg_advisory_xact_lock(hashtext(?))', [
      'namad-download',
    ]);
    return tx.findOne(NamadDownloadEntity, { status: 'running' });
  }

  @Cron(CronExpression.EVERY_5_SECONDS)
  async process() {
    if (this.processing) return;
    this.processing = true;
    try {
      const job = await this.fork().findOne(NamadDownloadEntity, {
        status: 'running',
      });
      if (!job) return;
      for (;;) {
        const step = await this.advance(job.id);
        if (!step) break;
        if (step.run) await this.imports.execute(step.run.id, step.run.attempt);
      }
    } finally {
      this.processing = false;
    }
  }

  // Commit the cursor with the new applying batch. A restart can replay the
  // current query or let the existing import worker finish the saved batch.
  private advance(id: number) {
    return this.fork().transactional(async (tx) => {
      const job = await tx.findOne(
        NamadDownloadEntity,
        { id },
        {
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      if (job?.status !== 'running') return;

      if (!job.remaining) {
        try {
          const regions = (await namadRegions()).filter(
            (region) =>
              !job.filters.regionId || region.id === job.filters.regionId,
          );
          if (!regions.length) throw invalidFilters();
          job.remaining = regions.map((region) => ({ region }));
        } catch (error) {
          this.logger.warn(
            `Namad import ${id} could not load regions: ${String(error)}`,
          );
          job.status = 'failed';
          return;
        }
        return {};
      }

      const [scope, ...remaining] = job.remaining;
      if (!scope) {
        job.status = job.failedScopes.length ? 'failed' : 'completed';
        return;
      }
      let snapshot: NamadSnapshot | undefined;
      try {
        if (scope.locality) {
          snapshot = await captureNamadSnapshot(scope.region, scope.locality);
        } else {
          const localities = (await namadLocalities(scope.region.id)).filter(
            (locality) =>
              !job.filters.localityId || locality.id === job.filters.localityId,
          );
          if (job.filters.localityId && !localities.length)
            throw invalidFilters();
          remaining.unshift(
            ...localities.map((locality) => ({ ...scope, locality })),
          );
        }
      } catch (error) {
        this.logger.warn(
          `Namad import ${id} could not process ${
            scope.locality?.id ?? scope.region.id
          }: ${String(error)}`,
        );
        job.failedScopes = [...job.failedScopes, scope];
      }
      job.remaining = remaining;
      if (!snapshot) return {};
      job.checked++;
      job.found += snapshot.rows.length;
      const run = snapshot.rows.length
        ? await this.imports.createAutomatic(tx, snapshot, job)
        : undefined;
      return { run };
    });
  }

  private fork() {
    return this.orm.em.fork() as SqlEntityManager;
  }
}

function alreadyRunning() {
  return new CodedConflictException(
    'hotel.namad.download_running',
    'A Namad import is already running.',
  );
}

function summary(job: NamadDownloadEntity) {
  return {
    id: job.id,
    status: job.status,
    checked: job.checked,
    found: job.found,
    createdAt: job.created_at,
    failedScopes: job.failedScopes.map(
      ({ locality, region }) => (locality ?? region).label,
    ),
  };
}
