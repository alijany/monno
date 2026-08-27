import {
  EntityRepository,
  ForeignKeyConstraintViolationException,
} from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { CrawlTargetStatus, TargetAccessibility } from '../crawler.constants';
import { CrawlTargetEntity } from './crawl-target.entity';
import {
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

/** `extraction_recipe_entity` -> "extraction recipe", for the refusal message. */
function describeBlocker(err: ForeignKeyConstraintViolationException): string {
  // Postgres names the referencing table on the error; the driver exception
  // copies the driver's own fields onto itself.
  const table = (err as { table?: string }).table;
  return table ? table.replace(/_entity$/, '').replace(/_/g, ' ') : 'other';
}

@Injectable()
export class CrawlTargetService extends BaseRepositoryService<CrawlTargetEntity> {
  constructor(
    @InjectRepository(CrawlTargetEntity)
    protected repository: EntityRepository<CrawlTargetEntity>,
  ) {
    super(repository);
  }

  async getByIdOrThrow(id: number): Promise<CrawlTargetEntity> {
    const target = await this.findOne({ id });
    if (!target) {
      throw new CodedNotFoundException(
        'crawler.target.not_found',
        `Crawl target ${id} not found`,
        { id },
      );
    }
    return target;
  }

  /**
   * Delete a target, letting the schema decide what that means for the rows
   * pointing at it: sessions and job history are the target's own bookkeeping
   * and cascade, an agency link is nulled, and a recipe, sample or schedule
   * restricts. Only the last case needs an answer here — it used to surface as
   * a raw driver error (500) instead of a refusal.
   */
  async deleteOrThrow(id: number): Promise<void> {
    const target = await this.getByIdOrThrow(id);
    try {
      await this.em.remove(target).flush();
    } catch (err) {
      if (err instanceof ForeignKeyConstraintViolationException) {
        throw new CodedConflictException(
          'crawler.target.delete_blocked',
          `Crawl target ${id} cannot be deleted while ${describeBlocker(
            err,
          )} records still reference it.`,
          { id, blocker: describeBlocker(err) },
        );
      }
      throw err;
    }
  }

  async setStatus(
    id: number,
    status: CrawlTargetStatus,
    error?: string,
  ): Promise<CrawlTargetEntity> {
    const target = await this.getByIdOrThrow(id);
    target.status = status;
    target.lastError = error ?? undefined;
    if (status === CrawlTargetStatus.RUNNING) {
      // keep lastCrawledAt until completion
    }
    await this.persistAndFlush(target);
    return target;
  }

  async markCrawled(id: number): Promise<void> {
    const target = await this.getByIdOrThrow(id);
    target.lastCrawledAt = new Date();
    target.accessibility = TargetAccessibility.ONLINE;
    await this.persistAndFlush(target);
  }
}
