import { MikroOrmModule } from '@mikro-orm/nestjs';
import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { InstagramModule } from 'src/instagram/instagram.module';
import { CommentAutoReplyEntity } from 'src/publishing/comment-auto-reply.entity';
import { PublishedMediaEntity } from 'src/publishing/published-media.entity';
import { ConversationEntity } from './conversation.entity';
import { EngagementCommentEntity } from './engagement-comment.entity';
import { EngagementMessageController } from './engagement-message.controller';
import { EngagementMessageProcessor } from './engagement-message.processor';
import { EngagementMessageService } from './engagement-message.service';
import { EngagementController } from './engagement.controller';
import { INSTAGRAM_MESSAGE_QUEUE } from './engagement.constants';
import { EngagementDataRemovalService } from './engagement.data-removal.service';
import { EngagementService } from './engagement.service';
import { MessageEntity } from './message.entity';

@Module({
  imports: [
    AgencyModule,
    InstagramModule,
    BullModule.registerQueue({ name: INSTAGRAM_MESSAGE_QUEUE }),
    MikroOrmModule.forFeature([
      EngagementCommentEntity,
      ConversationEntity,
      MessageEntity,
      PublishedMediaEntity,
      CommentAutoReplyEntity,
    ]),
  ],
  controllers: [EngagementController, EngagementMessageController],
  providers: [
    EngagementService,
    EngagementMessageService,
    EngagementMessageProcessor,
    EngagementDataRemovalService,
  ],
  exports: [
    EngagementService,
    EngagementMessageService,
    EngagementDataRemovalService,
  ],
})
export class EngagementModule {}
