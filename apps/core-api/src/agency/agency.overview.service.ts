import { EntityRepository, FilterQuery, raw } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { CrawlJobStatus } from 'src/crawler/crawler.constants';
import { CrawlJobEntity } from 'src/crawler/jobs/crawl-job.entity';
import { CrawlJobService } from 'src/crawler/jobs/crawl-job.service';
import { CrawlScheduleEntity } from 'src/crawler/scheduling/crawl-schedule.entity';
import { CrawlScheduleService } from 'src/crawler/scheduling/crawl-schedule.service';
import { TourSourceStatus } from 'src/tour/tour.constants';
import { TourEntity } from 'src/tour/tour.entity';
import { publicVisibilityWhere } from 'src/tour/tour.visibility';
import { AgencyChannelEntity } from './agency-channel.entity';
import {
  AgencyChannelType,
  AgencyStatus,
  WebsiteReviewStatus,
} from './agency.constants';
import { AgencyEntity } from './agency.entity';
import { AgencyService } from './agency.service';
import {
  AgencyTourCounts,
  AgencyWebsitePauseReason,
  AgencyWebsiteSync,
  MyAgencyOverviewResponse,
  toAgencyWebsiteSyncResult,
} from './dtos/agency-overview.dto';

/**
 * The agency's own front-door read model (E4-4): how many tours are ready or
 * listed, where they came from, which need work, and whether reading their
 * website still works — in one request.
 *
 * It exists as its own service rather than as more of {@link AgencyService}
 * because it is the one place that reads *across* domains: agency channels,
 * tours and the crawl engine's runs. Every one of those facts already has an
 * owner, so this composes them and adds no rule of its own — except the one
 * that matters here: nothing internal crosses the boundary. Target ids, job
 * ids, recipes and the raw failure text stay on the operator's side, and the
 * caller's agency arrives as an entity resolved from membership, never as an
 * argument the request could choose.
 */
@Injectable()
export class AgencyOverviewService {
  constructor(
    @InjectRepository(TourEntity)
    private readonly tourRepository: EntityRepository<TourEntity>,
    private readonly agencies: AgencyService,
    private readonly schedules: CrawlScheduleService,
    private readonly jobs: CrawlJobService,
  ) {}

  async forAgency(agency: AgencyEntity): Promise<MyAgencyOverviewResponse> {
    return {
      agencyStatus: agency.status,
      tours: await this.countTours(agency.id),
      websiteSync: await this.websiteSync(agency),
    };
  }

  // --- tours -------------------------------------------------------------

  /**
   * Six aggregates, never a list. The dashboard needs numbers, and loading an
   * agency's whole inventory to length it would grow with them.
   */
  private async countTours(agencyId: number): Promise<AgencyTourCounts> {
    const ready = this.readyWhere(agencyId);

    const [
      readyForListing,
      publiclyListed,
      needsAttention,
      fromWebsite,
      manual,
      awaitingSourceConfirmation,
    ] = await Promise.all([
      this.count(ready),
      this.count(this.publicWhere(agencyId)),
      this.count(this.attentionWhere(ready)),
      this.count({ ...ready, channel: AgencyChannelType.WEBSITE }),
      this.count({ ...ready, channel: AgencyChannelType.MANUAL }),
      // Narrows the ready rule's source-present `$in` to just the provisional
      // half: a candidate is still ready and still listed, which is exactly
      // why it is worth counting separately rather than subtracting later.
      this.count({
        ...ready,
        sourceStatus: TourSourceStatus.CANDIDATE_REMOVED,
      }),
    ]);

    return {
      readyForListing,
      publiclyListed,
      needsAttention,
      fromWebsite,
      manual,
      awaitingSourceConfirmation,
    };
  }

  private count(where: TourWhere): Promise<number> {
    return this.tourRepository.count(where as FilterQuery<TourEntity>);
  }

  /**
   * The public rule minus its one account-level clause.
   *
   * Derived by *removing* the agency-status key rather than restating the tour
   * conditions, so «آماده انتشار» and what the public listing actually selects
   * cannot drift apart — the same reason both forms of the rule live in
   * `tour.visibility.ts` (docs/engine/e4-agency-shell.md §2.7).
   */
  private readyWhere(agencyId: number): TourWhere {
    // Overwriting `agency` is the removal: the shared rule's only
    // account-level clause is the status filter under that key, and the
    // caller's own id takes its place.
    return { ...publicVisibilityWhere(), agency: agencyId };
  }

  /** The complete public rule, scoped to this agency. */
  private publicWhere(agencyId: number): TourWhere {
    const rule = publicVisibilityWhere();
    return { ...rule, agency: { ...rule.agency, id: agencyId } };
  }

  /**
   * The `MyTour.qualityIssues` rule as a query — missing date, price or photo
   * — matching the `attention` view of `/tours/me` so a count and the list it
   * links to can never disagree.
   */
  private attentionWhere(ready: TourWhere): TourWhere {
    return {
      ...ready,
      $and: [
        ...ready.$and,
        {
          $or: [
            { departureDate: null, departureDateRaw: null },
            { priceAmount: null },
            {
              [raw(
                (alias) => `coalesce(jsonb_array_length(${alias}.images), 0)`,
              )]: 0,
            },
          ],
        },
      ],
    };
  }

  // --- website sync ------------------------------------------------------

  /**
   * One state for the whole reading pipeline, in this order: nothing to read →
   * cannot run yet → stopped → in flight → how the last attempt went.
   *
   * Order matters more than the individual cases. A stopped crawl whose last
   * run succeeded must not report `healthy`, and an attempt in flight must not
   * be hidden behind a pause that no longer applies to it.
   */
  private async websiteSync(
    agency: AgencyEntity,
  ): Promise<AgencyWebsiteSync | null> {
    const channels = await this.agencies.listChannels(agency.id);
    const website = channels.find(
      (channel) => channel.type === AgencyChannelType.WEBSITE,
    );
    // No site recorded — including a recorded "we have no website". There is
    // no sync to report, and reporting an empty one would put a card on the
    // dashboard about a thing that does not exist.
    if (!website) return null;

    const target = website.crawlTarget;
    if (!target) return { state: 'awaiting_setup' };

    const [job, schedule] = await Promise.all([
      this.jobs.latestForTarget(target.id),
      this.schedules.getByTarget(target.id),
    ]);

    // Computed before the state, and kept whatever it turns out to be: an
    // agency that pauses reading does not lose the record of what the last
    // read found, and a failure must not erase the older success.
    const facts: AgencyWebsiteSync = {
      state: 'never_run',
      lastAttemptAt: (job?.startedAt ?? job?.created_at)?.toISOString(),
      lastSuccessfulAt: target.lastCrawledAt?.toISOString(),
      nextRunAt: schedule
        ? this.schedules.nextRunAt(schedule)?.toISOString()
        : undefined,
      latestResult:
        job?.status === CrawlJobStatus.COMPLETED
          ? toAgencyWebsiteSyncResult(job.stats)
          : undefined,
    };

    // A linked target with no schedule can never run on its own: that is
    // unfinished setup on our side, not something the agency paused.
    if (!schedule) return { ...facts, state: 'awaiting_setup' };

    const pauseReason = this.pauseReason(agency, website, schedule);
    if (pauseReason) {
      // No next run while stopped, even though the cron is still registered:
      // it would fire into a gate that refuses it, and «اجرای بعدی» printed
      // under «متوقف» is a promise the pause already broke.
      return { ...facts, nextRunAt: undefined, state: 'paused', pauseReason };
    }

    return { ...facts, state: this.attemptState(job) };
  }

  /**
   * Why reading is stopped, hardest stop first. A suspended agency outranks
   * their own consent switch because flipping consent back on would not
   * restart anything — naming the reason they *can* act on when it is not the
   * one holding them up is the more expensive lie.
   */
  private pauseReason(
    agency: AgencyEntity,
    website: AgencyChannelEntity,
    schedule: CrawlScheduleEntity,
  ): AgencyWebsitePauseReason | undefined {
    if (agency.status === AgencyStatus.SUSPENDED) return 'agency';
    if (!website.optIn) return 'consent';
    // A rejection stops the runs without unlinking the target (§2.6), so the
    // stop is real; the review verdict itself is not the agency's to read.
    if (website.reviewStatus === WebsiteReviewStatus.REJECTED) {
      return 'operations';
    }
    if (!schedule.enabled) return 'operations';
    return undefined;
  }

  private attemptState(job: CrawlJobEntity | null): AgencyWebsiteSync['state'] {
    switch (job?.status) {
      case CrawlJobStatus.PENDING:
      case CrawlJobStatus.QUEUED:
        return 'queued';
      case CrawlJobStatus.RUNNING:
        return 'running';
      case CrawlJobStatus.FAILED:
        return 'failed';
      case CrawlJobStatus.COMPLETED:
        return 'healthy';
      default:
        return 'never_run';
    }
  }
}

/**
 * The tour filters this service composes. `$and` is spread and appended to, so
 * it is required here rather than optional — the shape `publicVisibilityWhere`
 * already returns.
 */
type TourWhere = Record<string, unknown> & { $and: Record<string, unknown>[] };
