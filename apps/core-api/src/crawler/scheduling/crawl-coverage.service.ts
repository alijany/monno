import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { CRAWL_FRESHNESS_MISSED_OCCURRENCES } from '../crawler.constants';
import { CrawlJobService } from '../jobs/crawl-job.service';
import { CrawlTargetEntity } from '../targets/crawl-target.entity';
import { CrawlScheduleEntity } from './crawl-schedule.entity';
import { CrawlScheduleService } from './crawl-schedule.service';
import { occurrenceAfter } from './crawl-schedule.occurrence';

/**
 * The deadline for evidence taken at `anchor` under `schedule`: its second
 * expected occurrence afterwards. Undefined without an enabled schedule — no
 * occurrence is expected, so freshness is unknown, never assumed.
 */
export function freshnessDeadline(
  schedule: Pick<CrawlScheduleEntity, 'enabled' | 'cron' | 'timezone'> | null,
  anchor: Date,
): Date | undefined {
  if (!schedule?.enabled) return undefined;
  return occurrenceAfter(
    schedule.cron,
    schedule.timezone,
    anchor,
    CRAWL_FRESHNESS_MISSED_OCCURRENCES,
  );
}

/**
 * Source coverage deadlines (docs/engine/e1-extraction-engine.md §Source
 * coverage and tour freshness). A deadline is frozen when evidence is taken;
 * this service only supplies the ones that were never frozen — sources that
 * predate the policy, were unscheduled when last read, or have never been read
 * completely — from the real evidence stored for them. It never invents a read.
 */
@Injectable()
export class CrawlCoverageService {
  constructor(
    @InjectRepository(CrawlTargetEntity)
    private readonly targets: EntityRepository<CrawlTargetEntity>,
    private readonly schedules: CrawlScheduleService,
    private readonly jobs: CrawlJobService,
  ) {}

  /** The deadline for evidence a target's run takes at `anchor`. */
  async deadlineFor(targetId: number, anchor: Date): Promise<Date | undefined> {
    return freshnessDeadline(
      await this.schedules.getByTarget(targetId),
      anchor,
    );
  }

  /**
   * Freeze a first deadline for every enabled-schedule target that has none.
   * The anchor is the newest complete coverage actually stored; failing that,
   * the policy's enrollment instant, recorded as such and never as a read. The
   * write is conditional on the deadline still being absent, so concurrent
   * evaluators and a run committing meanwhile cannot overwrite each other.
   */
  async enroll(now = new Date()): Promise<number> {
    const [enabled] = await this.schedules.findAll({ enabled: true });
    const candidates = enabled.map((schedule) => schedule.target.id);
    if (!candidates.length) return 0;

    const unfrozen = await this.targets.find({
      id: { $in: candidates },
      coverageDueAt: null,
    });
    if (!unfrozen.length) return 0;

    const evidence = await this.jobs.latestCompleteCoverage(
      unfrozen.map((target) => target.id),
    );
    const scheduleByTarget = new Map(
      enabled.map((schedule) => [schedule.target.id, schedule]),
    );
    let enrolled = 0;
    for (const target of unfrozen) {
      const verifiedAt = target.coverageVerifiedAt ?? evidence.get(target.id);
      const enrolledAt = verifiedAt
        ? target.coverageEnrolledAt
        : target.coverageEnrolledAt ?? now;
      const dueAt = freshnessDeadline(
        scheduleByTarget.get(target.id) ?? null,
        verifiedAt ?? enrolledAt!,
      );
      if (!dueAt) continue;
      enrolled += await this.targets.getEntityManager().nativeUpdate(
        CrawlTargetEntity,
        { id: target.id, coverageDueAt: null },
        {
          ...(verifiedAt && { coverageVerifiedAt: verifiedAt }),
          ...(enrolledAt && { coverageEnrolledAt: enrolledAt }),
          coverageDueAt: dueAt,
        },
      );
    }
    return enrolled;
  }
}
