import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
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
import {
  AssignLeadDto,
  CreateLeadDto,
  LeadDetail,
  LeadListQueryDto,
  LeadListResponse,
  LeadOptionsResponse,
  LeadOutcomeDto,
  NextActionCommandDto,
  RecordLeadResponseDto,
  ReopenLeadDto,
  SetNextActionDto,
  UpdateLeadDto,
} from './dtos/lead.dto';
import { LeadService } from './lead.service';

/**
 * The agency's lead workspace. Agency and actor always come from the
 * authenticated request, never from the body or path, so another agency's
 * lead id reads as not found.
 *
 * Reads follow agency read; every write needs `LEAD_WRITE`. Responsibility is
 * work metadata — any permitted member may read, edit or reassign any of the
 * agency's leads.
 */
@Controller('leads')
@AgencyScoped(AgencyPermission.LEAD_WRITE)
export class LeadController {
  constructor(private readonly leads: LeadService) {}

  @Get()
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  list(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: LeadListQueryDto,
  ): Promise<LeadListResponse> {
    return this.leads.list(agency.id, user.id, query);
  }

  /** Declared before `:id` so the literal segment wins. */
  @Get('options')
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  options(@CurrentAgency() agency: AgencyEntity): Promise<LeadOptionsResponse> {
    return this.leads.options(agency.id);
  }

  @Get(':id')
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  detail(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<LeadDetail> {
    return this.leads.detail(agency.id, id);
  }

  @Post()
  async create(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Body(...formPipes) dto: CreateLeadDto,
  ): Promise<LeadDetail> {
    const id = await this.leads.create(agency, user, dto);
    return this.leads.detail(agency.id, id);
  }

  @Patch(':id')
  async update(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateLeadDto,
  ): Promise<LeadDetail> {
    await this.leads.update(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }

  @Post(':id/responses')
  async recordResponse(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: RecordLeadResponseDto,
  ): Promise<LeadDetail> {
    await this.leads.recordResponse(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }

  @Post(':id/assignment')
  async assign(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: AssignLeadDto,
  ): Promise<LeadDetail> {
    await this.leads.assign(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }

  // --- follow-up: internal work tracking; nothing here contacts a customer ---

  @Post(':id/next-action')
  async setNextAction(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: SetNextActionDto,
  ): Promise<LeadDetail> {
    await this.leads.setNextAction(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }

  @Post(':id/next-action/complete')
  async completeNextAction(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...validationPipes) dto: NextActionCommandDto,
  ): Promise<LeadDetail> {
    await this.leads.completeNextAction(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }

  @Post(':id/next-action/clear')
  async clearNextAction(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...validationPipes) dto: NextActionCommandDto,
  ): Promise<LeadDetail> {
    await this.leads.clearNextAction(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }

  @Post(':id/close')
  async close(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: LeadOutcomeDto,
  ): Promise<LeadDetail> {
    await this.leads.close(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }

  @Post(':id/reopen')
  async reopen(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...validationPipes) dto: ReopenLeadDto,
  ): Promise<LeadDetail> {
    await this.leads.reopen(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }

  /** Correct a closed lead's outcome; a correction is not another close. */
  @Patch(':id/outcome')
  async correctOutcome(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: LeadOutcomeDto,
  ): Promise<LeadDetail> {
    await this.leads.correctOutcome(agency.id, user, id, dto);
    return this.leads.detail(agency.id, id);
  }
}
