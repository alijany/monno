import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { InstagramModule } from 'src/instagram/instagram.module';
import { CommentAutoReplyEntity } from 'src/publishing/comment-auto-reply.entity';
import { PublishedMediaEntity } from 'src/publishing/published-media.entity';
import { EngagementCommentEntity } from './engagement-comment.entity';
import { EngagementController } from './engagement.controller';
import { EngagementDataRemovalService } from './engagement.data-removal.service';
import { EngagementService } from './engagement.service';

@Module({
  imports: [
    AgencyModule,
    InstagramModule,
    MikroOrmModule.forFeature([
      EngagementCommentEntity,
      PublishedMediaEntity,
      CommentAutoReplyEntity,
    ]),
  ],
  controllers: [EngagementController],
  providers: [EngagementService, EngagementDataRemovalService],
  exports: [EngagementService, EngagementDataRemovalService],
})
export class EngagementModule {}
