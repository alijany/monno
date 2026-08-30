import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { validationPipes } from 'src/libs/error/error.pipe.validation';
import { Role } from 'src/roles/roles.constants';
import { AgencyCrawlMonitorService } from './agency.crawl-monitor.service';
import {
  AgencyCrawlMonitorFilterDto,
  AgencyCrawlRunHistoryDto,
  AgencyTourChangeFilterDto,
} from './dtos/agency-crawl-monitor.query.dto';

/**
 * Read-only crawl monitoring for platform staff.
 *
 * Under `crawler/` because that is where the operator's other crawl routes
 * already live and where the dashboard looks, while the code sits in this
 * module: composing agency ownership with engine runs is this module's job,
 * and `CrawlerModule` stays a domain-agnostic engine that never imports an
 * agency.
 *
 * `RolesGuard`, not the agency authorization chain: this is staff looking
 * *across* agencies, not an agency acting for itself.
 */
@Controller('crawler/monitoring')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AgencyCrawlMonitorController {
  constructor(private readonly monitor: AgencyCrawlMonitorService) {}

  /** Health of every configured agency, with the caller's filter and page. */
  @Get('agencies')
  summary(@Query(...validationPipes) filters: AgencyCrawlMonitorFilterDto) {
    return this.monitor.summary(filters);
  }

  /** One agency's header answer, volume trend, and paged run timeline. */
  @Get('agencies/:agencyId')
  detail(
    @Param('agencyId', ParseIntPipe) agencyId: number,
    @Query(...validationPipes) history: AgencyCrawlRunHistoryDto,
  ) {
    return this.monitor.detail(agencyId, history.page, history.limit);
  }

  /** Which tours this agency's crawls created, changed or retired. */
  @Get('agencies/:agencyId/tour-changes')
  tourChanges(
    @Param('agencyId', ParseIntPipe) agencyId: number,
    @Query(...validationPipes) filters: AgencyTourChangeFilterDto,
  ) {
    return this.monitor.tourChanges(agencyId, filters);
  }

  /**
   * One tour's change timeline. The agency stays in the path rather than being
   * inferred from the tour, so the ownership check is on the pair the caller
   * asked about — a tour id alone would answer for any agency's inventory.
   */
  @Get('agencies/:agencyId/tours/:tourId/changes')
  tourTimeline(
    @Param('agencyId', ParseIntPipe) agencyId: number,
    @Param('tourId', ParseIntPipe) tourId: number,
  ) {
    return this.monitor.tourTimeline(agencyId, tourId);
  }

  /** One run's lifecycle, counters and bounded diagnosis. */
  @Get('runs/:jobId')
  run(@Param('jobId', ParseIntPipe) jobId: number) {
    return this.monitor.run(jobId);
  }
}
