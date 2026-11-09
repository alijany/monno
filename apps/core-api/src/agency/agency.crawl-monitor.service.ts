import { EntityRepository, FilterQuery } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { CrawlJobEntity } from 'src/crawler/jobs/crawl-job.entity';
import { CrawlJobService } from 'src/crawler/jobs/crawl-job.service';
import { CrawlScheduleEntity } from 'src/crawler/scheduling/crawl-schedule.entity';
import { CrawlScheduleService } from 'src/crawler/scheduling/crawl-schedule.service';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import { TourChangeEntity } from 'src/tour/tour-change.entity';
import { TourEntity } from 'src/tour/tour.entity';
import { AgencyChannelEntity } from './agency-channel.entity';
import { AgencyChannelType } from './agency.constants';
import {
  AgencyCrawlDetailResponse,
  AgencyCrawlRunDetail,
  AgencyCrawlSchedule,
  AgencyCrawlSummaryResponse,
  AgencyCrawlSummaryRow,
  AgencyTourChangesResponse,
  CRAWL_RUN_CHANGES,
  CRAWL_TIMELINE_RUNS,
  CRAWL_TREND_POINTS,
  TOUR_CHANGES_PAGE,
  TOUR_TIMELINE_EVENTS,
  TourChangeTimelineResponse,
  compareSummaryRows,
  compareVolume,
  countHealth,
  coverageOf,
  crawlHealthOf,
  hostOf,
  toRun,
  toRunDetail,
  toTourChange,
  toTourRef,
  traversalComplete,
} from './dtos/agency-crawl-monitor.dto';
import {
  AgencyCrawlMonitorFilterDto,
  AgencyTourChangeFilterDto,
  matchesHealthFilter,
} from './dtos/agency-crawl-monitor.query.dto';

/**
 * The operator's crawl monitor (E1-13): which agency's website is being read,
 * which stopped being read cleanly, and what one run actually did.
 *
 * It lives beside {@link AgencyOverviewService} for the same reason that one
 * does — this is the seam that may read *across* agency channels and the crawl
 * engine. The engine stays domain-agnostic and never learns what an agency is;
 * ownership is resolved the one authoritative way, through the website
 * channel's `crawlTarget`, so no `agencyId` column is added to a target and a
 * target nobody linked can never appear in an agency answer.
 *
 * Where the agency's own overview reduces everything to one reassuring word,
 * this keeps the evidence: the health verdict, the traversal completeness the
 * verdict was derived from, and the counters, so an operator can disagree with
 * the verdict by looking at what produced it.
 */
@Injectable()
export class AgencyCrawlMonitorService {
  constructor(
    @InjectRepository(AgencyChannelEntity)
    private readonly channelRepository: EntityRepository<AgencyChannelEntity>,
    @InjectRepository(TourEntity)
    private readonly tourRepository: EntityRepository<TourEntity>,
    @InjectRepository(TourChangeEntity)
    private readonly changeRepository: EntityRepository<TourChangeEntity>,
    private readonly schedules: CrawlScheduleService,
    private readonly jobs: CrawlJobService,
  ) {}

  /**
   * Every configured agency's health, then the caller's filter, order and page.
   *
   * Health cannot be computed in SQL — it reads the `stats.health` JSON of the
   * newest attempt — so the verdicts are built for the whole configured set and
   * the filter is applied after. That set is the agency websites an operator
   * has actually linked to a crawl target, which is the same bounded list the
   * crawler dashboard already renders in full; the batch job/schedule reads
   * below are what keep it to a fixed number of queries rather than a fixed
   * number per agency.
   *
   * `counts` deliberately ignores `search` and `health`: they are the entry
   * points *into* those filters, and a "needs attention: 0" that only means
   * "none matching your search" is the number an operator would act on wrongly.
   */
  async summary(
    filters: AgencyCrawlMonitorFilterDto,
  ): Promise<AgencyCrawlSummaryResponse> {
    const { page = 0, limit = 20 } = filters;
    const rows = await this.buildRows();

    const search = filters.search?.trim().toLowerCase();
    const filtered = rows.filter(
      (row) =>
        matchesHealthFilter(row, filters.health) &&
        (!search ||
          row.agencyName.toLowerCase().includes(search) ||
          row.source.host.toLowerCase().includes(search)),
    );

    return {
      counts: countHealth(rows),
      items: filtered.slice(page * limit, page * limit + limit),
      meta: {
        page,
        limit,
        total: filtered.length,
        pageCount: Math.ceil(filtered.length / limit),
      },
    };
  }

  /**
   * One agency's monitoring page: the same row the list shows, plus the volume
   * trend and the run timeline behind it.
   *
   * The row is rebuilt rather than passed in from the list, so opening the
   * detail after the list has gone stale shows the current verdict instead of
   * the one the operator clicked.
   */
  async detail(
    agencyId: number,
    page = 0,
    limit = CRAWL_TIMELINE_RUNS,
  ): Promise<AgencyCrawlDetailResponse> {
    const channel = await this.channelRepository.findOne(
      this.configuredWhere({ agency: agencyId }),
      { populate: ['agency', 'crawlTarget'] },
    );
    if (!channel?.crawlTarget) {
      throw new CodedBadRequestException(
        'crawler.monitor.not_configured',
        `Agency ${agencyId} has no crawled website`,
        { id: agencyId },
      );
    }

    const targetId = channel.crawlTarget.id;
    const [schedule, latest, completed, history] = await Promise.all([
      this.schedules.getByTarget(targetId),
      this.jobs.latestForTarget(targetId),
      this.jobs.completedForTargets([targetId], CRAWL_TREND_POINTS),
      this.jobs.search({ targetId, page, limit }),
    ]);

    const recentCompleted = completed.get(targetId) ?? [];

    return {
      ...this.toRow(channel, schedule, latest, recentCompleted),
      // Oldest first: a trend the reader scans left to right must not be
      // ordered by the query's convenience.
      trend: [...recentCompleted].reverse().map((job) => ({
        jobId: job.id,
        at: (job.finishedAt ?? job.created_at).toISOString(),
        found: job.stats?.found ?? 0,
        complete: traversalComplete(job.stats) === true,
      })),
      runs: history.items.map(toRun),
      runsMeta: history.meta,
    };
  }

  /**
   * One run in full. Scoped to the monitor's own population: a job whose target
   * no website channel links to is not an agency's run, and answering for it
   * here would be the ownership leak the summary is careful to avoid.
   */
  async run(jobId: number): Promise<AgencyCrawlRunDetail> {
    const job = await this.jobs.findOne({ id: jobId });
    if (!job || !(await this.isAgencyTarget(job.target.id))) {
      throw new CodedBadRequestException(
        'crawler.job.not_found',
        `Job ${jobId} not found`,
        { id: jobId },
      );
    }

    // Bounded, and counted separately: a run that touched three hundred tours
    // must still say so without shipping three hundred rows into a disclosure
    // the operator opened to read four lines of diagnosis.
    const [changes, total] = await this.changeRepository.findAndCount(
      { job: jobId },
      {
        populate: ['tour', 'job'],
        orderBy: { created_at: 'DESC', id: 'DESC' },
        limit: CRAWL_RUN_CHANGES,
      },
    );
    return toRunDetail(job, changes, total);
  }

  /**
   * One agency's recorded tour changes, newest first (E1-13).
   *
   * Scoped by the tour's own agency rather than by the run's target: that is
   * the ownership fact the route parameter names, and it holds even for a
   * channel whose crawl target was relinked afterwards. A change belonging to
   * another agency's tour therefore cannot reach this answer at all.
   */
  async tourChanges(
    agencyId: number,
    filters: AgencyTourChangeFilterDto,
  ): Promise<AgencyTourChangesResponse> {
    const { page = 0, limit = TOUR_CHANGES_PAGE } = filters;
    const search = filters.search?.trim();

    const tourWhere: Record<string, unknown> = { agency: agencyId };
    if (search) {
      tourWhere.$or = [
        { title: { $ilike: `%${search}%` } },
        { sourceUrl: { $ilike: `%${search}%` } },
      ];
    }

    const where: FilterQuery<TourChangeEntity> = {
      tour: tourWhere,
      ...(filters.kind ? { kind: filters.kind } : {}),
    } as FilterQuery<TourChangeEntity>;

    const [items, total] = await this.changeRepository.findAndCount(where, {
      populate: ['tour', 'job'],
      orderBy: { created_at: 'DESC', id: 'DESC' },
      limit,
      offset: page * limit,
    });

    return {
      items: items.map(toTourChange),
      meta: { page, limit, total, pageCount: Math.ceil(total / limit) },
    };
  }

  /**
   * One tour's change timeline, under its current source presence.
   *
   * The tour is loaded through the route's agency, so a mismatched pair is a
   * not-found rather than a filtered-empty timeline — an empty list would read
   * as "this tour never changed", which is a different and wrong answer.
   */
  async tourTimeline(
    agencyId: number,
    tourId: number,
  ): Promise<TourChangeTimelineResponse> {
    const tour = await this.tourRepository.findOne({
      id: tourId,
      agency: agencyId,
    });
    if (!tour) {
      throw new CodedBadRequestException(
        'crawler.monitor.tour_not_found',
        `Tour ${tourId} not found for agency ${agencyId}`,
        { id: tourId },
      );
    }

    const [events, total] = await this.changeRepository.findAndCount(
      { tour: tourId },
      {
        populate: ['tour', 'job'],
        orderBy: { created_at: 'DESC', id: 'DESC' },
        limit: TOUR_TIMELINE_EVENTS,
      },
    );

    return { tour: toTourRef(tour), events: events.map(toTourChange), total };
  }

  // --- composition -------------------------------------------------------

  /** One health row per configured agency, in a fixed number of queries. */
  private async buildRows(): Promise<AgencyCrawlSummaryRow[]> {
    const channels = await this.channelRepository.find(this.configuredWhere(), {
      populate: ['agency', 'crawlTarget'],
      orderBy: { id: 'ASC' },
    });
    const targetIds = channels
      .map((channel) => channel.crawlTarget?.id)
      .filter((id): id is number => id != null);

    const [schedules, latest, completed] = await Promise.all([
      this.schedules.listByTargets(targetIds),
      this.jobs.latestForTargets(targetIds),
      // Two is all a run-to-run comparison needs; the trend's ten are loaded
      // only on the detail, for one target.
      this.jobs.completedForTargets(targetIds, 2),
    ]);

    return channels
      .map((channel) => {
        const targetId = channel.crawlTarget!.id;
        return this.toRow(
          channel,
          schedules.get(targetId) ?? null,
          latest.get(targetId) ?? null,
          completed.get(targetId) ?? [],
        );
      })
      .sort(compareSummaryRows);
  }

  /**
   * The one row shape both endpoints answer with.
   *
   * `lastAttemptAt` and `lastSuccessAt` are separate facts and stay separate: a
   * newer failure must never overwrite the record of when the site was last
   * actually read.
   */
  private toRow(
    channel: AgencyChannelEntity,
    schedule: CrawlScheduleEntity | null,
    latest: CrawlJobEntity | null,
    recentCompleted: CrawlJobEntity[],
  ): AgencyCrawlSummaryRow {
    const target = channel.crawlTarget!;
    const [newestCompleted, previousCompleted] = recentCompleted;

    return {
      agencyId: channel.agency.id,
      agencyName: channel.agency.name,
      source: {
        channelId: channel.id,
        targetId: target.id,
        host: hostOf(channel.address),
        address: channel.address,
      },
      health: crawlHealthOf(latest),
      coverage: coverageOf(target),
      schedule: this.scheduleOf(schedule),
      lastAttemptAt: (latest?.startedAt ?? latest?.created_at)?.toISOString(),
      lastSuccessAt: (
        newestCompleted?.finishedAt ?? newestCompleted?.created_at
      )?.toISOString(),
      latestFound: newestCompleted?.stats?.found,
      volume: compareVolume(newestCompleted, previousCompleted),
    };
  }

  /**
   * Scheduling as its own answer. `nextRunAt` is only promised while the cron
   * is enabled — printing one under a paused schedule is a promise the pause
   * already broke, the same rule the agency's own overview follows.
   */
  private scheduleOf(
    schedule: CrawlScheduleEntity | null,
  ): AgencyCrawlSchedule {
    if (!schedule) return { state: 'unscheduled' };
    return {
      state: schedule.enabled ? 'scheduled' : 'paused',
      cron: schedule.cron,
      timezone: schedule.timezone,
      nextRunAt: this.schedules.nextRunAt(schedule)?.toISOString(),
    };
  }

  /**
   * What "configured" means, in one place: a website channel that an operator
   * linked to a crawl target. Everything this service answers is scoped by it,
   * which is what stops an unlinked target from reaching an agency response.
   */
  private configuredWhere(
    extra: FilterQuery<AgencyChannelEntity> = {},
  ): FilterQuery<AgencyChannelEntity> {
    return {
      type: AgencyChannelType.WEBSITE,
      crawlTarget: { $ne: null },
      ...(extra as object),
    } as FilterQuery<AgencyChannelEntity>;
  }

  private async isAgencyTarget(targetId: number): Promise<boolean> {
    const count = await this.channelRepository.count(
      this.configuredWhere({ crawlTarget: targetId }),
    );
    return count > 0;
  }
}
