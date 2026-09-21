import {
  Body,
  Controller,
  Delete,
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
  CreatePublicReplyDto,
  EngagementCommentResponse,
  EngagementCommentsResponse,
  EngagementPostsResponse,
  ListEngagementCommentsDto,
  RefreshEngagementCommentsDto,
} from './dtos/engagement-comment.dto';
import { EngagementService } from './engagement.service';

@Controller('engagement/comments')
@AgencyScoped(AgencyPermission.ENGAGEMENT_WRITE)
export class EngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Get('posts')
  @RequireAgencyPermission()
  listPosts(
    @CurrentAgency({ optional: true }) agency: AgencyEntity | null,
  ): Promise<EngagementPostsResponse> {
    if (!agency)
      return Promise.resolve({
        connected: false,
        commentsReady: false,
        items: [],
      });
    return this.engagement.listPosts(agency.id);
  }

  @Get()
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  list(
    @CurrentAgency() agency: AgencyEntity,
    @Query(...validationPipes) query: ListEngagementCommentsDto,
  ): Promise<EngagementCommentsResponse> {
    return this.engagement.listComments(
      agency.id,
      query.postId,
      query.filter,
      query.page,
      query.limit,
    );
  }

  @Post('refresh')
  async refresh(
    @CurrentAgency() agency: AgencyEntity,
    @Body(...validationPipes) dto: RefreshEngagementCommentsDto,
  ): Promise<{ refreshed: number }> {
    return {
      refreshed: await this.engagement.refreshPost(agency.id, dto.postId),
    };
  }

  @Post(':id/replies')
  reply(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: CreatePublicReplyDto,
  ): Promise<EngagementCommentResponse> {
    return this.engagement.reply(agency, id, dto.message, dto.requestKey);
  }

  @Delete(':id')
  async delete(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ deleted: boolean }> {
    await this.engagement.delete(agency.id, id);
    return { deleted: true };
  }
}
