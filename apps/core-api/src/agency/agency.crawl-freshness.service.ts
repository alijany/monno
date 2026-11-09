import {
  CreateRequestContext,
  EntityRepository,
  MikroORM,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  CrawlCoverageService,
  freshnessDeadline,
} from 'src/crawler/scheduling/crawl-coverage.service';
import { CrawlScheduleService } from 'src/crawler/scheduling/crawl-schedule.service';
import { NotificationEvent } from 'src/notification/notification.constants';
import { UserResolverService } from 'src/notification/services/user-resolver.service';
import { TourEntity } from 'src/tour/tour.entity';
import { UserEntity } from 'src/user/user.entity';
import { AgencyChannelEntity } from './agency-channel.entity';
import { AgencyCrawlOverdueAlertEntity } from './agency-crawl-overdue-alert.entity';
import { AgencyChannelType } from './agency.constants';
import { AgencyNotifier } from './agency.notifier';

/** Tours given a first deadline per pass; the rest follow on the next tick. */
const TOUR_BACKFILL_BATCH = 500;

/**
 * Keeps freshness evidence complete and tells platform admins when an agency's
 * source falls overdue (docs/engine/e1-extraction-engine.md §Source coverage
 * and tour freshness), at bootstrap and every minute.
 *
 * It lives on the agency side for the reason the crawl monitor does: an alert
 * names an agency and links to that agency's crawl page, and only this side
 * may resolve a target to its agency.
 *
 * Nothing here observes anything. Deadlines it supplies are derived from
 * evidence already stored, and an overdue state only ever ends when a crawl
 * records new complete coverage. Every step fails on its own, logged: an
 * alert that could not be sent never hides the overdue state the monitor
 * shows, and nothing here can fail or alter a crawl.
 */
@Injectable()
export class AgencyCrawlFreshnessService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AgencyCrawlFreshnessService.name);

  constructor(
    // Required by @CreateRequestContext: bootstrap and cron run outside HTTP.
    private readonly orm: MikroORM,
    @InjectRepository(AgencyChannelEntity)
    private readonly channels: EntityRepository<AgencyChannelEntity>,
    @InjectRepository(TourEntity)
    private readonly tours: EntityRepository<TourEntity>,
    @InjectRepository(AgencyCrawlOverdueAlertEntity)
    private readonly alerts: EntityRepository<AgencyCrawlOverdueAlertEntity>,
    private readonly coverage: CrawlCoverageService,
    private readonly schedules: CrawlScheduleService,
    private readonly users: UserResolverService,
    private readonly notifier: AgencyNotifier,
  ) {}

  @CreateRequestContext()
  async onApplicationBootstrap(): Promise<void> {
    await this.evaluate();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  @CreateRequestContext()
  async tick(): Promise<void> {
    await this.evaluate();
  }

  async evaluate(now = new Date()): Promise<void> {
    await this.step('source enrollment', () => this.coverage.enroll(now));
    await this.step('tour deadlines', () => this.backfillTourDeadlines());
    await this.step('overdue alerts', () => this.alertOverdue(now));
  }

  /**
   * Give crawled tours that have none a first deadline, from their own stored
   * `sourceSeenAt` and their source's current enabled schedule — the rows
   * from before the policy, and the ones observed while the schedule was
   * paused or absent. Never a new observation; a hand-entered tour is skipped.
   */
  async backfillTourDeadlines(): Promise<number> {
    const channels = await this.scheduledChannels();
    if (!channels.length) return 0;
    const scheduleByChannel = new Map(
      channels.map(({ channel, schedule }) => [channel.id, schedule]),
    );

    const pending = await this.tours.find(
      {
        sourceChannel: { $in: [...scheduleByChannel.keys()] },
        channel: { $ne: AgencyChannelType.MANUAL },
        sourceFreshUntil: null,
      },
      { limit: TOUR_BACKFILL_BATCH, orderBy: { id: 'ASC' } },
    );

    let updated = 0;
    for (const tour of pending) {
      const due = freshnessDeadline(
        scheduleByChannel.get(tour.sourceChannel!.id) ?? null,
        tour.sourceSeenAt,
      );
      if (!due) continue;
      // Conditional: a crawl that observed the tour meanwhile froze its own.
      updated += await this.tours
        .getEntityManager()
        .nativeUpdate(
          TourEntity,
          { id: tour.id, sourceFreshUntil: null },
          { sourceFreshUntil: due },
        );
    }
    return updated;
  }

  /**
   * One in-app alert per platform admin per overdue episode. The claim row
   * goes first and the alert only follows a claim this call won, so any
   * number of evaluators, restarts and retries alert once. A paused or
   * unscheduled source is shown as overdue in the monitor but not alerted on:
   * no refresh is expected of it.
   */
  async alertOverdue(now = new Date()): Promise<number> {
    const overdue = (await this.scheduledChannels()).filter(
      ({ channel }) =>
        channel.crawlTarget!.coverageDueAt &&
        channel.crawlTarget!.coverageDueAt <= now,
    );
    if (!overdue.length) return 0;

    const admins = await this.users.getAdminUsers();
    let sent = 0;
    for (const { channel } of overdue) {
      const target = channel.crawlTarget!;
      for (const admin of admins) {
        if (!(await this.claim(target.id, target.coverageDueAt!, admin))) {
          continue;
        }
        await this.notifier.notifyUser(
          admin,
          NotificationEvent.CRAWL_SOURCE_OVERDUE,
          {
            message: `${channel.agency.name}'s website missed its expected crawl refreshes.`,
            link: `/dashboard/crawler/agencies/${channel.agency.id}`,
            metadata: {
              agencyId: channel.agency.id,
              agencyName: channel.agency.name,
              dueAt: target.coverageDueAt!.toISOString(),
            },
          },
        );
        sent += 1;
      }
    }
    return sent;
  }

  /** Website channels linked to a target whose schedule is enabled. */
  private async scheduledChannels() {
    const channels = await this.channels.find(
      { type: AgencyChannelType.WEBSITE, crawlTarget: { $ne: null } },
      { populate: ['agency', 'crawlTarget'] },
    );
    const schedules = await this.schedules.listByTargets(
      channels.map((channel) => channel.crawlTarget!.id),
    );
    return channels
      .map((channel) => ({
        channel,
        schedule: schedules.get(channel.crawlTarget!.id),
      }))
      .filter(({ schedule }) => schedule?.enabled) as {
      channel: AgencyChannelEntity;
      schedule: NonNullable<ReturnType<typeof schedules.get>>;
    }[];
  }

  /** Insert the episode/recipient claim; false when it already existed. */
  private async claim(
    targetId: number,
    dueAt: Date,
    recipient: UserEntity,
  ): Promise<boolean> {
    const fork = this.alerts.getEntityManager().fork();
    try {
      await fork.persistAndFlush(
        fork.create(AgencyCrawlOverdueAlertEntity, {
          target: targetId,
          dueAt,
          recipient: recipient.id,
        }),
      );
      return true;
    } catch (err) {
      if (err instanceof UniqueConstraintViolationException) return false;
      throw err;
    }
  }

  private async step(name: string, work: () => Promise<unknown>) {
    try {
      await work();
    } catch (err) {
      this.logger.error(
        `Crawl freshness ${name} failed: ${(err as Error).message}`,
      );
    }
  }
}
