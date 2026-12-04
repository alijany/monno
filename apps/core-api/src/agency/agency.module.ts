import { AgencyCrawlOverdueAlertEntity } from './agency-crawl-overdue-alert.entity';
import { AgencyCrawlFreshnessService } from './agency.crawl-freshness.service';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { CrawlerModule } from 'src/crawler/crawler.module';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { NotificationModule } from 'src/notification/notification.module';
import { RolesEntity } from 'src/roles/roles.entity';
import { SmsModule } from 'src/sms/sms.module';
import { ManagedAccountModule } from 'src/managed-account/managed-account.module';
import { TourChangeEntity } from 'src/tour/tour-change.entity';
import { TourEntity } from 'src/tour/tour.entity';
import { UserEntity } from 'src/user/user.entity';
import { AgencyChannelEntity } from './agency-channel.entity';
import { AgencyController } from './agency.controller';
import { AgencyCrawlMonitorController } from './agency.crawl-monitor.controller';
import { AgencyCrawlMonitorService } from './agency.crawl-monitor.service';
import { AgencyEntity } from './agency.entity';
import { AgencyMeController } from './agency.me.controller';
import { AgencyMemberService } from './agency.member.service';
import { AgencyMembersController } from './agency.members.controller';
import { AgencyMembershipsController } from './agency.memberships.controller';
import { AgencyNotifier } from './agency.notifier';
import { AgencyOverviewService } from './agency.overview.service';
import { AgencyService } from './agency.service';
import { AgencyContextGuard } from './guards/agency-context.guard';
import { AgencyPermissionsGuard } from './guards/agency-permissions.guard';
import { AgencySuspensionGuard } from './guards/agency-suspension.guard';

/**
 * Travel agencies, their content channels (website/telegram/...) with explicit
 * opt-in consent per channel, and who may act for them.
 *
 * Membership is `RolesEntity` rows scoped to an agency rather than a table of
 * its own, so the guards that enforce it live here — beside the service that
 * writes those rows — and are exported for the modules that already import
 * this one (tours, publishing, Instagram).
 */
@Module({
  // InstagramAccountEntity, TourEntity, RolesEntity and UserEntity are
  // registered (not their modules imported) so the review queue can read
  // connection state, the website card its tour count, the crawl monitor which
  // tours a run changed, and membership its rows
  // — InstagramModule already depends on this one, and entity registration
  // provides a repository without creating a module edge.
  imports: [
    MikroOrmModule.forFeature([
      AgencyEntity,
      AgencyChannelEntity,
      AgencyCrawlOverdueAlertEntity,
      InstagramAccountEntity,
      TourEntity,
      TourChangeEntity,
      RolesEntity,
      UserEntity,
    ]),
    // For `AgencyNotifier`, the domain's single entry point for telling people
    // what happened. One-way: nothing under notification/ knows about agencies.
    NotificationModule,
    // For the schedule half of a stop (§2.10), and for the latest run behind
    // the agency's own overview. One-way as well: the engine never imports
    // this module — it asks the domain through the crawl gate that
    // `extraction/` registers for `agency-site`.
    CrawlerModule,
    // Only for `SmsService.isEnabled`: whether this deployment can reach a
    // colleague invited by phone number at all.
    SmsModule,
    // The account behind an invitation or a staff-named manager, and staff
    // corrections to a manager's contact details.
    ManagedAccountModule,
  ],
  providers: [
    AgencyService,
    AgencyMemberService,
    AgencyOverviewService,
    AgencyCrawlMonitorService,
    AgencyCrawlFreshnessService,
    AgencyNotifier,
    AgencyContextGuard,
    AgencyPermissionsGuard,
    AgencySuspensionGuard,
  ],
  // Everything with a literal first segment before the admin controller:
  // `/agencies/me`, `/agencies/me/members` and `/agencies/memberships` must
  // match before `/agencies/:id`, which would otherwise swallow them and fail
  // them through `ParseIntPipe`.
  controllers: [
    // A distinct `crawler/monitoring` prefix, so staff-wide crawl reads never
    // compete with `/agencies/:id` for a path segment.
    AgencyCrawlMonitorController,
    AgencyMeController,
    AgencyMembersController,
    AgencyMembershipsController,
    AgencyController,
  ],
  exports: [AgencyService, AgencyMemberService, AgencyNotifier],
})
export class AgencyModule {}
