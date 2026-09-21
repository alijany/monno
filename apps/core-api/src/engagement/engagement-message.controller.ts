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
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import {
  EngagementConversationsResponse,
  EngagementMessageResponse,
  EngagementMessagesResponse,
  ListEngagementConversationsDto,
  ListEngagementMessagesDto,
  SendEngagementMessageDto,
} from './dtos/engagement-message.dto';
import { EngagementMessageService } from './engagement-message.service';

@Controller('engagement/conversations')
@AgencyScoped(AgencyPermission.ENGAGEMENT_WRITE)
export class EngagementMessageController {
  constructor(private readonly engagementMessages: EngagementMessageService) {}

  @Get()
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  list(
    @CurrentAgency() agency: AgencyEntity,
    @Query(...validationPipes) query: ListEngagementConversationsDto,
  ): Promise<EngagementConversationsResponse> {
    return this.engagementMessages.listConversations(
      agency.id,
      query.filter,
      query.page,
      query.limit,
    );
  }

  @Get(':id/messages')
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  listMessages(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Query(...validationPipes) query: ListEngagementMessagesDto,
  ): Promise<EngagementMessagesResponse> {
    return this.engagementMessages.listMessages(
      agency.id,
      id,
      query.page,
      query.limit,
    );
  }

  @Post(':id/messages')
  send(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: SendEngagementMessageDto,
  ): Promise<EngagementMessageResponse> {
    return this.engagementMessages.sendMessage(
      agency,
      id,
      dto.message,
      dto.requestKey,
    );
  }
}
