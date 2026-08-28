import { InjectQueue } from '@nestjs/bull';
import { EntityRepository, FilterQuery } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bull';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { CRAWL_JOBS_QUEUE, CrawlJobStatus } from '../crawler.constants';
import { CrawlGateRegistry } from '../gate/crawl-gate.registry';
import { CrawlTargetService } from '../targets/crawl-target.service';
import { CrawlJobEntity } from './crawl-job.entity';
import { CrawlJobFilterDto, CreateCrawlJobDto } from './dtos/crawl-job.dto';
import {
  CodedBadRequestException,
  CodedConflictException,
} from 'src/libs/error/error.exception.coded';

/** Payload pushed onto the Bull queue. Keep it minimal — load the rest by id. */
export interface CrawlJobPayload {
  jobId: number;
}

@Injectable()
export class CrawlJobService extends BaseRepositoryService<CrawlJobEntity> {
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
   * Create a job record and enqueue it for processing.
   *
   * Every run enters here — the cron tick, the operator's "run now", and any
   * domain that stands a target up — so the domain's own stop is asked for here
   * rather than at each caller. Refusing before the row is written keeps a
   * blocked target's history free of jobs that were never going to run.
   */
  async enqueue(
    targetId: number,
    dto: CreateCrawlJobDto,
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

    const job = await this.create({
      target,
      params: dto.params,
      status: CrawlJobStatus.PENDING,
    });

    await this.queue.add(
      { jobId: job.id },
      { removeOnComplete: 100, removeOnFail: 100 },
    );

    job.status = CrawlJobStatus.QUEUED;
    await this.persistAndFlush(job);
    return job;
  }

  async cancel(jobId: number): Promise<CrawlJobEntity> {
    const job = await this.findOne({ id: jobId });
    if (!job) {
      throw new CodedBadRequestException(
        'crawler.job.not_found',
        `Job ${jobId} not found`,
        { id: jobId },
      );
    }
    if (
      job.status === CrawlJobStatus.COMPLETED ||
      job.status === CrawlJobStatus.FAILED
    ) {
      throw new CodedBadRequestException(
        'crawler.job.already_finished',
        'Job already finished',
      );
    }
    job.status = CrawlJobStatus.CANCELED;
    job.finishedAt = new Date();
    await this.persistAndFlush(job);
    return job;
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
