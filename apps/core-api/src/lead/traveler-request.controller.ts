import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from 'src/agency/decorators/require-agency-permission.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import { UserEntity } from 'src/user/user.entity';
import { CreateLeadDto, LeadDetail } from './dtos/lead.dto';
import {
  RejectTravelerRequestDto,
  TravelerRequestDetail,
  TravelerRequestListQueryDto,
  TravelerRequestListResponse,
} from './dtos/traveler-request.dto';
import { LeadService } from './lead.service';
import { TravelerRequestService } from './traveler-request.service';

/**
 * The agency's incoming traveler requests — the lead workspace's Requests tab.
 * Agency and actor come from the authenticated request, so another agency's
 * request id reads as not found. Reads follow agency read; every decision
 * needs `LEAD_WRITE` and is refused while the agency is suspended.
 */
@Controller('lead-requests')
@AgencyScoped(AgencyPermission.LEAD_WRITE)
export class TravelerRequestController {
  constructor(
    private readonly requests: TravelerRequestService,
    private readonly leads: LeadService,
  ) {}

  @Get()
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  list(
    @CurrentAgency() agency: AgencyEntity,
    @Query(...validationPipes) query: TravelerRequestListQueryDto,
  ): Promise<TravelerRequestListResponse> {
    return this.requests.list(agency.id, query);
  }

  @Get(':id')
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  detail(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TravelerRequestDetail> {
    return this.requests.detail(agency.id, id);
  }

  /** Answers with the lead it became — the existing one on a repeat. */
  @Post(':id/accept')
  async accept(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: CreateLeadDto,
  ): Promise<LeadDetail> {
    const leadId = await this.requests.accept(agency.id, user, id, dto);
    return this.leads.detail(agency.id, leadId);
  }

  @Post(':id/reject')
  async reject(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: RejectTravelerRequestDto,
  ): Promise<TravelerRequestDetail> {
    await this.requests.reject(agency.id, user, id, dto);
    return this.requests.detail(agency.id, id);
  }

  @Post(':id/restore')
  async restore(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TravelerRequestDetail> {
    await this.requests.restore(agency.id, user, id);
    return this.requests.detail(agency.id, id);
  }
}
