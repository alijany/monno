import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import { AgencyScoped } from 'src/agency/decorators/require-agency-permission.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import { validationPipes } from 'src/libs/error/error.pipe.validation';
import { Role } from 'src/roles/roles.constants';
import {
  AdminLeadReportQueryDto,
  LeadReport,
  LeadReportQueryDto,
} from './dtos/lead-report.dto';
import { LeadReportService } from './lead-report.service';

/**
 * The agency's own report tab. The agency comes from the caller's membership,
 * never from the query, so there is no parameter that could name another one.
 */
@Controller('lead-reports')
@AgencyScoped(AgencyPermission.AGENCY_READ)
export class LeadReportController {
  constructor(private readonly reports: LeadReportService) {}

  @Get()
  report(
    @CurrentAgency() agency: AgencyEntity,
    @Query(...validationPipes) query: LeadReportQueryDto,
  ): Promise<LeadReport> {
    return this.reports.report(
      {
        agencyId: agency.id,
        captureMethod: query.captureMethod ?? null,
        source: query.source || null,
      },
      query,
    );
  }
}

/**
 * The platform's learning report: the same aggregate, across agencies or for
 * one. Structural counts and agency-authored labels only — there is no
 * drill-down to a person, a message or a note from here.
 */
@Controller('admin/lead-reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class LeadReportAdminController {
  constructor(private readonly reports: LeadReportService) {}

  @Get()
  report(
    @Query(...validationPipes) query: AdminLeadReportQueryDto,
  ): Promise<LeadReport> {
    // Source labels are one agency's own words; pooling them across agencies
    // would treat unrelated terms as one category.
    if (query.source && !query.agencyId) {
      throw new CodedBadRequestException(
        'lead_report.source_needs_agency',
        'Choose an agency before filtering by its source labels.',
      );
    }
    return this.reports.report(
      {
        agencyId: query.agencyId ?? null,
        captureMethod: query.captureMethod ?? null,
        source: query.source || null,
      },
      query,
      { perAgency: true },
    );
  }
}
