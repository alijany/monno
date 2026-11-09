import {
  CreateRequestContext,
  EntityRepository,
  MikroORM,
} from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { CrawlJobService } from '../jobs/crawl-job.service';
import { CrawlTargetService } from '../targets/crawl-target.service';
import { CrawlScheduleEntity } from './crawl-schedule.entity';
import { UpsertCrawlScheduleDto } from './dtos/crawl-schedule.dto';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import { latestOccurrence } from './crawl-schedule.occurrence';

@Injectable()
export class CrawlScheduleService
  extends BaseRepositoryService<CrawlScheduleEntity>
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(CrawlScheduleService.name);

  constructor(
    @InjectRepository(CrawlScheduleEntity)
    protected repository: EntityRepository<CrawlScheduleEntity>,
    // Required by @CreateRequestContext for cron/bootstrap (no HTTP context).
    private readonly orm: MikroORM,
    private readonly scheduler: SchedulerRegistry,
    private readonly jobService: CrawlJobService,
    private readonly targetService: CrawlTargetService,
  ) {
    super(repository);
  }

  /**
   * Register every enabled cron, then claim what each schedule missed while
   * no process was running — at most its newest occurrence, never a replay of
   * every interval. Every process does this; the occurrence claim makes sure
   * only one of them gets it.
   */
  @CreateRequestContext()
  async onApplicationBootstrap(): Promise<void> {
    const [schedules] = await this.findAll({ enabled: true });
    for (const schedule of schedules) this.syncCron(schedule);
    this.logger.log(
      `Registered ${schedules.length} enabled crawl schedule(s).`,
    );
    for (const schedule of schedules) {
      await this.runScheduled(schedule.id, schedule.revision);
    }
  }

  // --- CRUD -------------------------------------------------------------

  async list(): Promise<CrawlScheduleEntity[]> {
    const [items] = await this.findAll({}, { populate: ['target'] as never });
    return items;
  }

  async getByTarget(targetId: number): Promise<CrawlScheduleEntity | null> {
    return this.findOne(
      { target: targetId },
      { populate: ['target'] as never },
    );
  }

  /**
   * The schedules of many targets at once, keyed by target id — the same
   * question {@link getByTarget} answers, asked by a screen that shows every
   * configured target's next run in one list.
   */
  async listByTargets(
    targetIds: number[],
  ): Promise<Map<number, CrawlScheduleEntity>> {
    if (!targetIds.length) return new Map();
    const [schedules] = await this.findAll({ target: { $in: targetIds } });
    return new Map(schedules.map((schedule) => [schedule.target.id, schedule]));
  }

  /** Create or replace a target's schedule, then (re)register its cron. */
  async upsert(
    targetId: number,
    dto: UpsertCrawlScheduleDto,
  ): Promise<CrawlScheduleEntity> {
    const target = await this.targetService.getByIdOrThrow(targetId);
    this.assertValidCron(dto.cron, dto.timezone);

    let schedule = await this.getByTarget(targetId);
    const patch = {
      cron: dto.cron,
      timezone: dto.timezone ?? schedule?.timezone ?? 'UTC',
      crawlDelayMs: dto.crawlDelayMs ?? schedule?.crawlDelayMs,
      maxScrolls: dto.maxScrolls ?? schedule?.maxScrolls,
      enabled: dto.enabled ?? schedule?.enabled ?? false,
    };

    if (schedule) {
      this.em.assign(schedule, patch);
    } else {
      schedule = this.repository.create({ target, ...patch });
    }
    await this.revise(schedule);
    return schedule;
  }

  async setEnabled(
    targetId: number,
    enabled: boolean,
  ): Promise<CrawlScheduleEntity> {
    const schedule = await this.getByTarget(targetId);
    if (!schedule) {
      throw new CodedBadRequestException(
        'crawler.schedule.not_configured',
        'No schedule configured for this target.',
      );
    }
    schedule.enabled = enabled;
    await this.revise(schedule);
    return schedule;
  }

  /**
   * Save an edited, paused or resumed schedule as a new revision. Occurrences
   * up to now are no longer owed — resuming does not catch up on the pause —
   * the old revision's cron can no longer claim, and runs it queued but never
   * started are canceled. A run already executing is left alone.
   */
  private async revise(schedule: CrawlScheduleEntity): Promise<void> {
    schedule.revision = (schedule.revision ?? 0) + 1;
    schedule.lastOccurrenceAt = new Date();
    await this.persistAndFlush(schedule);
    const canceled = await this.jobService.cancelUnstartedForSchedule(
      schedule.id,
    );
    if (canceled) {
      this.logger.log(
        `Schedule ${schedule.id} changed; canceled ${canceled} unstarted run(s).`,
      );
    }
    this.syncCron(schedule);
  }

  async remove(targetId: number): Promise<void> {
    const schedule = await this.getByTarget(targetId);
    if (!schedule) return;
    this.unregisterCron(schedule.id);
    await this.em.removeAndFlush(schedule);
  }

  /** Enqueue a job immediately (the "run now" button). */
  async runNow(targetId: number) {
    const schedule = await this.getByTarget(targetId);
    return this.jobService.enqueue(targetId, {
      params: schedule ? this.paramsFor(schedule) : undefined,
    });
  }

  /** Build the provider params (politeness/scroll depth) for a scheduled run. */
  private paramsFor(
    schedule: CrawlScheduleEntity,
  ): Record<string, number> | undefined {
    const params: Record<string, number> = {};
    if (schedule.crawlDelayMs != null)
      params.crawlDelayMs = schedule.crawlDelayMs;
    if (schedule.maxScrolls != null) params.maxScrolls = schedule.maxScrolls;
    return Object.keys(params).length ? params : undefined;
  }

  /** Next fire time for a schedule's cron (computed, for display). */
  nextRunAt(schedule: CrawlScheduleEntity): Date | undefined {
    if (!schedule.enabled) return undefined;
    try {
      const job = new CronJob(
        schedule.cron,
        () => {},
        null,
        false,
        schedule.timezone,
      );
      const next = job.nextDate() as unknown as {
        toJSDate?: () => Date;
      };
      return next.toJSDate
        ? next.toJSDate()
        : new Date(next as unknown as string);
    } catch {
      return undefined;
    }
  }

  // --- cron wiring ------------------------------------------------------

  private cronName(id: number): string {
    return `crawl-schedule-${id}`;
  }

  private assertValidCron(cron: string, timezone?: string): void {
    try {
      // Constructing validates the expression (and timezone) without starting.
      new CronJob(cron, () => {}, null, false, timezone ?? 'UTC');
    } catch (err: any) {
      throw new CodedBadRequestException(
        'crawler.schedule.invalid_cron',
        `Invalid cron expression or timezone: ${err?.message ?? err}`,
        { reason: String(err?.message ?? err) },
      );
    }
  }

  /** Register (or replace) the cron for a schedule if enabled, else remove it. */
  private syncCron(schedule: CrawlScheduleEntity): void {
    this.unregisterCron(schedule.id);
    if (!schedule.enabled) return;
    const revision = schedule.revision;
    const job = new CronJob(
      schedule.cron,
      () => void this.runScheduled(schedule.id, revision),
      null,
      false,
      schedule.timezone,
    );
    this.scheduler.addCronJob(this.cronName(schedule.id), job as never);
    job.start();
    this.logger.log(
      `Scheduled target ${schedule.target.id} ("${schedule.cron}" ${schedule.timezone}).`,
    );
  }

  private unregisterCron(id: number): void {
    const name = this.cronName(id);
    try {
      if (this.scheduler.getCronJobs().has(name)) {
        this.scheduler.deleteCronJob(name);
      }
    } catch (err: any) {
      this.logger.warn(`Failed to remove cron ${name}: ${err?.message ?? err}`);
    }
  }

  /**
   * Claim the schedule's newest due occurrence and enqueue its run. Runs on
   * every cron tick of every process, and once per schedule at bootstrap.
   *
   * The claim is a compare-and-set on `lastOccurrenceAt`, conditioned on the
   * revision the cron was registered under: the first caller for an
   * occurrence moves the cursor and runs it; every other caller — another
   * process, a repeated tick, a cron left over from before an edit — changes
   * nothing. When the target already has a live run the occurrence is served
   * by that run rather than a second one.
   */
  @CreateRequestContext()
  async runScheduled(
    scheduleId: number,
    revision: number,
    now = new Date(),
  ): Promise<void> {
    const schedule = await this.findOne(
      { id: scheduleId },
      { populate: ['target'] as never, refresh: true },
    );
    if (!schedule || !schedule.enabled || schedule.revision !== revision) {
      return;
    }
    const due = latestOccurrence(schedule.cron, schedule.timezone, now);
    if (!due) return;

    const claimed = await this.em.nativeUpdate(
      CrawlScheduleEntity,
      {
        id: scheduleId,
        enabled: true,
        revision,
        $or: [{ lastOccurrenceAt: null }, { lastOccurrenceAt: { $lt: due } }],
      },
      { lastOccurrenceAt: due },
    );
    if (!claimed) return;

    try {
      const job = await this.jobService.enqueue(
        schedule.target.id,
        { params: this.paramsFor(schedule) },
        { scheduleId, scheduledFor: due },
      );
      schedule.lastRunAt = now;
      schedule.lastJobId = job.id;
      await this.persistAndFlush(schedule);
      this.logger.log(
        `Schedule ${scheduleId} occurrence ${due.toISOString()} -> job ${
          job.id
        } for target ${schedule.target.id}.`,
      );
    } catch (err: any) {
      // The occurrence stays claimed: it was due, and it was refused (a domain
      // gate, a missing target), not merely missed.
      this.logger.error(
        `Schedule ${scheduleId} occurrence ${due.toISOString()} not enqueued: ${
          err?.message ?? err
        }`,
      );
    }
  }
}
