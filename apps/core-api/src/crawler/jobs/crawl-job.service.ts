import { randomUUID } from 'crypto';
import { InjectQueue } from '@nestjs/bull';
import {
  EntityManager,
  EntityRepository,
  FilterQuery,
  LockMode,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bull';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import {
  CRAWL_DISPATCH_MAX_ATTEMPTS,
  CrawlTargetStatus,
  CRAWL_DISPATCH_RETRY_MS,
  CRAWL_JOBS_QUEUE,
  CRAWL_LEASE_MS,
  CRAWL_RUN_DEADLINE_MS,
  CrawlJobFailureReason,
  CrawlJobStatus,
  LIVE_CRAWL_JOB_STATUSES,
} from '../crawler.constants';
import { CrawlGateRegistry } from '../gate/crawl-gate.registry';
import { CrawlTargetService } from '../targets/crawl-target.service';
import { CrawlJobEntity, CrawlJobStats } from './crawl-job.entity';
import { CrawlJobFilterDto, CreateCrawlJobDto } from './dtos/crawl-job.dto';
import {
  CodedBadRequestException,
  CodedConflictException,
} from 'src/libs/error/error.exception.coded';

/** Payload pushed onto the Bull queue. Keep it minimal — load the rest by id. */
export interface CrawlJobPayload {
  jobId: number;
}

/** The schedule occurrence a run serves (see `CrawlScheduleService`). */
export interface CrawlOccurrence {
  scheduleId: number;
  scheduledFor: Date;
}

/** A worker's hold on a run it started. */
export interface CrawlRunLease {
  token: string;
  startedAt: Date;
  deadlineAt: Date;
}

/** A running run the reconciler finalized, and why. */
export interface ReapedRun {
  jobId: number;
  targetId: number;
  reason: CrawlJobFailureReason;
}

/** What one dispatch reconciliation pass did. */
export interface DispatchReconciliation {
  /** True when the queue could not be inspected; nothing was decided. */
  uncertain: boolean;
  redispatched: number[];
  exhausted: number[];
}

/** Unstarted states: the only ones a dispatch, start or unstarted-cancel acts on. */
const UNSTARTED = [CrawlJobStatus.PENDING, CrawlJobStatus.QUEUED];

/** How long one queue call may take before it counts as unanswered. */
const QUEUE_CALL_TIMEOUT_MS = 5_000;

/** The stable Bull id of a durable run: one queue entry per row, ever. */
export function crawlQueueJobId(jobId: number): string {
  return `crawl-job-${jobId}`;
}

/**
 * Run lifecycle (docs/engine/e1-extraction-engine.md §Scheduled-run ownership
 * and recovery). Every transition after creation is a conditional update on
 * the row's current state — and, once running, on the worker's lease token —
 * so a late enqueue acknowledgement, a second delivery, a reaped worker or a
 * cancel each lose cleanly instead of overwriting a decision already made.
 */
@Injectable()
export class CrawlJobService extends BaseRepositoryService<CrawlJobEntity> {
  private readonly logger = new Logger(CrawlJobService.name);

  constructor(
    @InjectRepository(CrawlJobEntity)
    protected repository: EntityRepository<CrawlJobEntity>,
    @InjectQueue(CRAWL_JOBS_QUEUE)
    private readonly queue: Queue<CrawlJobPayload>,
    private readonly targetService: CrawlTargetService,
    private readonly gates: CrawlGateRegistry,
  ) {
    super(repository);
  }

  /**
   * Claim a run for a target and hand it to the queue.
   *
   * Every run enters here — the cron tick, the operator's "run now", and any
   * domain that stands a target up — so the domain's own stop is asked for here
   * rather than at each caller. Refusing before the row is written keeps a
   * blocked target's history free of jobs that were never going to run.
   *
   * A target has at most one live run. When one already exists — another
   * click, another process's cron tick — that run is returned instead of a
   * second one, and nothing is dispatched again.
   */
  async enqueue(
    targetId: number,
    dto: CreateCrawlJobDto,
    occurrence?: CrawlOccurrence,
  ): Promise<CrawlJobEntity> {
    const target = await this.targetService.getByIdOrThrow(targetId);

    const blocked = await this.gates.blockReason(target);
    if (blocked) {
      throw new CodedConflictException(
        blocked.code,
        blocked.message,
        blocked.params,
      );
    }

    const { id, created } = await this.claim(target.id, dto, occurrence);
    if (created) await this.dispatch(id);
    return this.reload(id);
  }

  /**
   * Hand a durable run to the queue under its stable id. Counts the attempt
   * first, so a process that dies mid-call still spent one of the run's
   * {@link CRAWL_DISPATCH_MAX_ATTEMPTS}. Returns whether the queue accepted it.
   */
  async dispatch(jobId: number, now = new Date()): Promise<boolean> {
    const job = await this.reload(jobId);
    if (
      !UNSTARTED.includes(job.status) ||
      job.dispatchAttempts >= CRAWL_DISPATCH_MAX_ATTEMPTS
    ) {
      return false;
    }
    const counted = await this.em.nativeUpdate(
      CrawlJobEntity,
      {
        id: jobId,
        status: { $in: UNSTARTED },
        dispatchAttempts: job.dispatchAttempts,
      },
      { dispatchAttempts: job.dispatchAttempts + 1, lastDispatchAt: now },
    );
    if (!counted) return false;

    try {
      await withTimeout(
        this.queue.add(
          { jobId },
          {
            jobId: crawlQueueJobId(jobId),
            // One delivery per attempt: re-running a crawl whose sink may have
            // committed is an operator decision, never a backoff timer's.
            attempts: 1,
            removeOnComplete: 100,
            removeOnFail: 100,
          },
        ),
        'queue add',
      );
    } catch (err) {
      this.logger.warn(
        `Crawl job ${jobId} dispatch attempt ${
          job.dispatchAttempts + 1
        } failed: ${(err as Error).message}`,
      );
      return false;
    }

    // A late acknowledgement moves only a row nothing else has moved: a worker
    // that already started it, or a cancel, wins.
    await this.em.nativeUpdate(
      CrawlJobEntity,
      { id: jobId, status: CrawlJobStatus.PENDING },
      { status: CrawlJobStatus.QUEUED },
    );
    return true;
  }

  /**
   * Stop a run. An unstarted run never starts; a running one loses its lease,
   * so whatever its worker still does cannot be committed.
   */
  async cancel(jobId: number): Promise<CrawlJobEntity> {
    const job = await this.findOne({ id: jobId });
    if (!job) {
      throw new CodedBadRequestException(
        'crawler.job.not_found',
        `Job ${jobId} not found`,
        { id: jobId },
      );
    }
    const wasRunning = job.status === CrawlJobStatus.RUNNING;
    const canceled = await this.em.nativeUpdate(
      CrawlJobEntity,
      { id: jobId, status: { $in: [...LIVE_CRAWL_JOB_STATUSES] } },
      {
        status: CrawlJobStatus.CANCELED,
        finishedAt: new Date(),
        leaseToken: null,
        leaseExpiresAt: null,
      },
    );
    if (!canceled) {
      throw new CodedBadRequestException(
        'crawler.job.already_finished',
        'Job already finished',
      );
    }
    await this.removeQueued(jobId);
    const reloaded = await this.reload(jobId);
    if (wasRunning) {
      await this.targetService.setStatus(
        reloaded.target.id,
        CrawlTargetStatus.READY,
      );
    }
    return reloaded;
  }

  /**
   * Cancel a schedule's runs that never started — the claims an edit or pause
   * made obsolete. A run already executing is left to finish.
   */
  async cancelUnstartedForSchedule(scheduleId: number): Promise<number> {
    return this.em.nativeUpdate(
      CrawlJobEntity,
      { scheduleId, status: { $in: UNSTARTED } },
      {
        status: CrawlJobStatus.CANCELED,
        error: 'The schedule changed before this run started.',
        finishedAt: new Date(),
      },
    );
  }

  /** Cancel an unstarted run a domain gate now refuses. */
  async cancelUnstarted(jobId: number, reason: string): Promise<boolean> {
    const affected = await this.em.nativeUpdate(
      CrawlJobEntity,
      { id: jobId, status: { $in: UNSTARTED } },
      {
        status: CrawlJobStatus.CANCELED,
        error: reason,
        finishedAt: new Date(),
      },
    );
    return affected === 1;
  }

  // --- worker ownership --------------------------------------------------

  /**
   * Take ownership of an unstarted run: RUNNING, a fresh lease and the run's
   * deadline. Returns the lease, or null when the run is not startable here
   * (canceled, or another delivery already started it).
   */
  async start(jobId: number, now = new Date()): Promise<CrawlRunLease | null> {
    const lease = {
      token: randomUUID(),
      startedAt: now,
      deadlineAt: new Date(now.getTime() + CRAWL_RUN_DEADLINE_MS),
    };
    const started = await this.em.nativeUpdate(
      CrawlJobEntity,
      { id: jobId, status: { $in: UNSTARTED } },
      {
        status: CrawlJobStatus.RUNNING,
        startedAt: now,
        leaseToken: lease.token,
        leaseExpiresAt: new Date(now.getTime() + CRAWL_LEASE_MS),
        deadlineAt: lease.deadlineAt,
      },
    );
    return started ? lease : null;
  }

  /**
   * Extend a live lease. False once the lease lapsed, the deadline passed, or
   * someone else (cancel, reaper) took the run: renewal never revives a run.
   */
  async renew(
    jobId: number,
    token: string,
    now = new Date(),
  ): Promise<boolean> {
    const renewed = await this.em.nativeUpdate(
      CrawlJobEntity,
      {
        id: jobId,
        status: CrawlJobStatus.RUNNING,
        leaseToken: token,
        leaseExpiresAt: { $gt: now },
        deadlineAt: { $gt: now },
      },
      { leaseExpiresAt: new Date(now.getTime() + CRAWL_LEASE_MS) },
    );
    return renewed === 1;
  }

  /**
   * Lock the run for its commit, inside `tx`, if this worker still holds a
   * live lease. While the lock is held the reconciler skips the row, so the
   * sink's writes and the run's completion commit together or not at all.
   */
  lockOwned(
    tx: EntityManager,
    jobId: number,
    token: string,
    now = new Date(),
  ): Promise<CrawlJobEntity | null> {
    return tx.findOne(
      CrawlJobEntity,
      {
        id: jobId,
        status: CrawlJobStatus.RUNNING,
        leaseToken: token,
        leaseExpiresAt: { $gt: now },
        deadlineAt: { $gt: now },
      },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
  }

  /** Finish as failed, only while still the owner. */
  async failOwned(
    jobId: number,
    token: string,
    failure: {
      reason: CrawlJobFailureReason;
      error: string;
      stats?: CrawlJobStats;
      debug?: CrawlJobEntity['debug'];
    },
  ): Promise<boolean> {
    const affected = await this.em.nativeUpdate(
      CrawlJobEntity,
      { id: jobId, status: CrawlJobStatus.RUNNING, leaseToken: token },
      {
        status: CrawlJobStatus.FAILED,
        failureReason: failure.reason,
        error: failure.error,
        stats: failure.stats,
        debug: failure.debug,
        finishedAt: new Date(),
        leaseToken: null,
        leaseExpiresAt: null,
      },
    );
    return affected === 1;
  }

  // --- reconciliation ----------------------------------------------------

  /**
   * Finalize running runs nobody owns any more: a lapsed lease is an
   * interruption, a passed deadline a timeout, and no lease at all a run from
   * before ownership existed. Rows a worker has locked for its commit are
   * skipped — that worker is alive and about to answer for itself.
   *
   * Decided from the database alone. Whether Redis can be reached says
   * nothing about whether a worker died.
   */
  async reapAbandoned(now = new Date()): Promise<ReapedRun[]> {
    return this.em.transactional(async (tx) => {
      const stale = await tx.find(
        CrawlJobEntity,
        {
          status: CrawlJobStatus.RUNNING,
          $or: [
            { leaseExpiresAt: null },
            { leaseExpiresAt: { $lte: now } },
            { deadlineAt: { $lte: now } },
          ],
        },
        { lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE, refresh: true },
      );
      return stale.map((job) => {
        const reason = !job.leaseExpiresAt
          ? CrawlJobFailureReason.LEGACY_UNKNOWN
          : job.deadlineAt && job.deadlineAt <= now
          ? CrawlJobFailureReason.TIMED_OUT
          : CrawlJobFailureReason.INTERRUPTED;
        job.status = CrawlJobStatus.FAILED;
        job.failureReason = reason;
        job.error = REAP_MESSAGES[reason];
        job.finishedAt = now;
        job.leaseToken = undefined;
        job.leaseExpiresAt = undefined;
        return { jobId: job.id, targetId: job.target.id, reason };
      });
    });
  }

  /**
   * Re-dispatch unstarted runs the queue does not hold, under the same id, at
   * most {@link CRAWL_DISPATCH_MAX_ATTEMPTS} times in total and at least
   * {@link CRAWL_DISPATCH_RETRY_MS} apart; past that the run fails as
   * undispatched and its target claim is released. If the queue cannot be
   * asked, nothing is decided.
   */
  async reconcileDispatch(now = new Date()): Promise<DispatchReconciliation> {
    const result: DispatchReconciliation = {
      uncertain: false,
      redispatched: [],
      exhausted: [],
    };
    const [unstarted] = await this.findAll(
      { status: { $in: UNSTARTED } },
      { orderBy: { id: 'ASC' } },
    );

    for (const job of unstarted) {
      let held: boolean;
      try {
        held = await this.queueHolds(job.id);
      } catch (err) {
        this.logger.warn(
          `Crawl queue could not be inspected; dispatch state left as is: ${
            (err as Error).message
          }`,
        );
        result.uncertain = true;
        return result;
      }
      if (held) continue;

      if (job.dispatchAttempts >= CRAWL_DISPATCH_MAX_ATTEMPTS) {
        const failed = await this.em.nativeUpdate(
          CrawlJobEntity,
          { id: job.id, status: { $in: UNSTARTED } },
          {
            status: CrawlJobStatus.FAILED,
            failureReason: CrawlJobFailureReason.DISPATCH_FAILED,
            error: REAP_MESSAGES[CrawlJobFailureReason.DISPATCH_FAILED],
            finishedAt: now,
          },
        );
        if (failed) result.exhausted.push(job.id);
        continue;
      }
      const due =
        !job.lastDispatchAt ||
        now.getTime() - job.lastDispatchAt.getTime() >= CRAWL_DISPATCH_RETRY_MS;
      if (due && (await this.dispatch(job.id, now))) {
        result.redispatched.push(job.id);
      }
    }
    return result;
  }

  /**
   * Whether the queue still holds this run for a worker. A finished queue entry
   * for a row that never started is removed, so the same id can be added again.
   */
  private async queueHolds(jobId: number): Promise<boolean> {
    const queued = await withTimeout(
      this.queue.getJob(crawlQueueJobId(jobId)),
      'queue lookup',
    );
    if (!queued) return false;
    const state = await withTimeout(queued.getState(), 'queue state');
    if (state === 'completed' || state === 'failed') {
      await withTimeout(queued.remove(), 'queue remove');
      return false;
    }
    return true;
  }

  /** Best-effort: drop a canceled run's waiting queue entry. */
  private async removeQueued(jobId: number): Promise<void> {
    try {
      const queued = await withTimeout(
        this.queue.getJob(crawlQueueJobId(jobId)),
        'queue lookup',
      );
      const state = queued && (await withTimeout(queued.getState(), 'state'));
      if (state === 'waiting' || state === 'delayed' || state === 'paused') {
        await withTimeout(queued!.remove(), 'queue remove');
      }
    } catch {
      // The row is canceled either way; a delivery that still arrives skips it.
    }
  }

  /**
   * Insert the run row, or find the one the target (or the occurrence) already
   * has. The insert happens in a fork, so a refused claim leaves the caller's
   * unit of work untouched.
   */
  private async claim(
    targetId: number,
    dto: CreateCrawlJobDto,
    occurrence?: CrawlOccurrence,
  ): Promise<{ id: number; created: boolean }> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const fork = this.em.fork();
      const row = fork.create(CrawlJobEntity, {
        target: targetId,
        params: dto.params,
        status: CrawlJobStatus.PENDING,
        scheduleId: occurrence?.scheduleId,
        scheduledFor: occurrence?.scheduledFor,
      });
      try {
        await fork.persistAndFlush(row);
        return { id: row.id, created: true };
      } catch (err) {
        if (!(err instanceof UniqueConstraintViolationException)) throw err;
      }
      const existing =
        (occurrence &&
          (await this.findOne(
            {
              scheduleId: occurrence.scheduleId,
              scheduledFor: occurrence.scheduledFor,
            },
            { refresh: true },
          ))) ||
        (await this.findOne(
          { target: targetId, status: { $in: [...LIVE_CRAWL_JOB_STATUSES] } },
          { refresh: true },
        ));
      // The live run may have finished between the refusal and the read; the
      // second pass then claims normally.
      if (existing) return { id: existing.id, created: false };
    }
    throw new CodedConflictException(
      'crawler.job.claim_contended',
      `Crawl target ${targetId} is being claimed concurrently; try again.`,
      { targetId },
    );
  }

  private reload(id: number): Promise<CrawlJobEntity> {
    return this.repository.findOneOrFail(
      { id },
      { populate: ['target'] as never, refresh: true },
    );
  }

  /**
   * The most recent attempt against one target, whatever became of it — what a
   * domain surface needs to say whether reading a source is currently working.
   * `search()` answers the operator's paged history; this answers "what
   * happened last", which is a different question and a different index.
   *
   * Canceled runs are skipped on purpose: a job stopped before it read
   * anything is not an outcome to report as the target's current state.
   */
  latestForTarget(targetId: number): Promise<CrawlJobEntity | null> {
    return this.findOne(
      { target: targetId, status: { $ne: CrawlJobStatus.CANCELED } },
      { orderBy: { created_at: 'DESC', id: 'DESC' } },
    );
  }

  /**
   * The newest non-canceled attempt for each of many targets, in one round
   * trip — {@link latestForTarget} asked once per target is the same question
   * with N queries, and the operator monitor asks it for every configured
   * agency on one screen.
   *
   * Two steps on purpose: a window function ranks the rows and returns only
   * ids, then the ORM hydrates those ids. The alternative — reading whole job
   * rows in SQL — would bypass entity mapping for the `stats` JSON that the
   * health verdict is computed from.
   */
  async latestForTargets(
    targetIds: number[],
  ): Promise<Map<number, CrawlJobEntity>> {
    const jobs = await this.rankedForTargets(targetIds, 1, [
      CrawlJobStatus.CANCELED,
    ]);
    return new Map(
      [...jobs.entries()].map(([targetId, rows]) => [targetId, rows[0]]),
    );
  }

  /**
   * The newest `perTarget` *completed* runs for each of many targets, newest
   * first — the volume history a trend and a run-to-run comparison read.
   */
  completedForTargets(
    targetIds: number[],
    perTarget: number,
  ): Promise<Map<number, CrawlJobEntity[]>> {
    return this.rankedForTargets(targetIds, perTarget, undefined, [
      CrawlJobStatus.COMPLETED,
    ]);
  }

  /**
   * When the newest completed run with an explicitly complete traversal
   * started, per target — the stored evidence a source's freshness anchors on
   * when its deadline is first derived. Runs without a health report, or with
   * an incomplete traversal, are not that evidence.
   */
  async latestCompleteCoverage(
    targetIds: number[],
  ): Promise<Map<number, Date>> {
    if (!targetIds.length) return new Map();
    const rows = await this.em
      .getConnection()
      .execute<{ target_id: number; at: Date }[]>(
        `SELECT DISTINCT ON (target_id) target_id, coalesce(started_at, created_at) AS at
         FROM crawl_job_entity
        WHERE target_id IN (${targetIds.map(() => '?').join(',')})
          AND status = ?
          AND (stats -> 'health' -> 'traversal' ->> 'complete') = 'true'
        ORDER BY target_id, created_at DESC, id DESC`,
        [...targetIds, CrawlJobStatus.COMPLETED],
      );
    return new Map(rows.map((row) => [row.target_id, new Date(row.at)]));
  }

  /**
   * Per-target top-N by recency. `exclude` and `only` are mutually exclusive
   * ways to say which statuses count; both are inlined as bound placeholders,
   * never interpolated.
   */
  private async rankedForTargets(
    targetIds: number[],
    perTarget: number,
    exclude?: CrawlJobStatus[],
    only?: CrawlJobStatus[],
  ): Promise<Map<number, CrawlJobEntity[]>> {
    const grouped = new Map<number, CrawlJobEntity[]>();
    if (!targetIds.length) return grouped;

    const params: unknown[] = [...targetIds];
    let statusFilter = '';
    if (exclude?.length) {
      statusFilter = ` AND status NOT IN (${exclude.map(() => '?').join(',')})`;
      params.push(...exclude);
    } else if (only?.length) {
      statusFilter = ` AND status IN (${only.map(() => '?').join(',')})`;
      params.push(...only);
    }
    params.push(perTarget);

    const ranked = await this.em.getConnection().execute<{ id: number }[]>(
      `SELECT id FROM (
         SELECT id,
                row_number() OVER (
                  PARTITION BY target_id ORDER BY created_at DESC, id DESC
                ) AS rn
           FROM crawl_job_entity
          WHERE target_id IN (${targetIds
            .map(() => '?')
            .join(',')})${statusFilter}
       ) ranked
        WHERE rn <= ?`,
      params,
    );
    if (!ranked.length) return grouped;

    const [jobs] = await this.findAll(
      { id: { $in: ranked.map((row) => row.id) } },
      { orderBy: { created_at: 'DESC', id: 'DESC' } },
    );

    for (const job of jobs) {
      const targetId = job.target.id;
      const rows = grouped.get(targetId);
      if (rows) rows.push(job);
      else grouped.set(targetId, [job]);
    }
    return grouped;
  }

  async search(filters: CrawlJobFilterDto) {
    const { page = 0, limit = 10, targetId, status } = filters;
    const where: FilterQuery<CrawlJobEntity> = {};
    if (targetId) where.target = targetId;
    if (status) where.status = status;

    const [items, total] = await this.findAll(where, {
      orderBy: { created_at: 'DESC' },
      limit,
      offset: page * limit,
      populate: ['target'] as never,
    });

    return {
      items,
      meta: { page, limit, total, pageCount: Math.ceil(total / limit) },
    };
  }
}

/** Operator-facing explanations the engine itself writes onto a failed run. */
const REAP_MESSAGES: Record<CrawlJobFailureReason, string> = {
  [CrawlJobFailureReason.ERROR]: 'The crawl failed.',
  [CrawlJobFailureReason.INTERRUPTED]:
    'The worker running this crawl stopped before it finished. Anything it had not committed was discarded.',
  [CrawlJobFailureReason.TIMED_OUT]:
    'The crawl passed its execution deadline and was stopped. Anything it had not committed was discarded.',
  [CrawlJobFailureReason.DISPATCH_FAILED]:
    'The job queue never accepted this run, so it did not start.',
  [CrawlJobFailureReason.LEGACY_UNKNOWN]:
    'This run was in progress before run tracking was introduced; its outcome is unknown.',
};

export function crawlFailureMessage(reason: CrawlJobFailureReason): string {
  return REAP_MESSAGES[reason];
}

/** A queue call that never answers (Redis down, offline queue) is an error. */
async function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out`)),
          QUEUE_CALL_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
