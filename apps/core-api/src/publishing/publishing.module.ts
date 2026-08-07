import { BullModule } from '@nestjs/bull';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { InstagramModule } from 'src/instagram/instagram.module';
import { NotificationModule } from 'src/notification/notification.module';
import { S3StorageModule } from 'src/storage/s3-storage.module';
import { TourEntity } from 'src/tour/tour.entity';
import { CommentAutoReplyEntity } from './comment-auto-reply.entity';
import { CommentAutoReplyProcessor } from './comment-auto-reply.processor';
import { CommentAutoReplyService } from './comment-auto-reply.service';
import { PublishedMediaEntity } from './published-media.entity';
import { PublishAssetService } from './publish-asset.service';
import { PublishingController } from './publishing.controller';
import {
  COMMENT_REPLY_QUEUE,
  PUBLISH_POST_QUEUE,
} from './publishing.constants';
import { PublishingDispatcher } from './publishing.dispatcher';
import { PublishingProcessor } from './publishing.processor';
import { PublishingService } from './publishing.service';
import { ScheduledPostEntity } from './scheduled-post.entity';

/**
 * The post planner — pillar B of E2 (`docs/engine/e2-engagement-agent.md` §8).
 *
 * Composes, schedules and publishes posts on the agency's own connected
 * account, and records the media→tour mapping that gives the engagement agent
 * its tier-1 context (§7). It owns *when* a post goes out; `src/instagram/`
 * remains the only code that talks to Meta.
 *
 * `TourEntity` is registered rather than importing `TourModule`, matching what
 * `AgencyModule` does: a repository is all that is needed to validate a tour
 * link, and that avoids a module edge for one lookup.
 */
@Module({
  imports: [
    BullModule.registerQueue(
      { name: PUBLISH_POST_QUEUE },
      // Produced by the webhook receiver in `src/instagram/`, consumed here.
      // The queue is the seam that keeps the dependency one-way: the connector
      // reports what Meta said without knowing this planner exists.
      { name: COMMENT_REPLY_QUEUE },
    ),
    MikroOrmModule.forFeature([
      ScheduledPostEntity,
      PublishedMediaEntity,
      CommentAutoReplyEntity,
      TourEntity,
    ]),
    AgencyModule,
    InstagramModule,
    NotificationModule,
    S3StorageModule,
  ],
  controllers: [PublishingController],
  providers: [
    PublishingService,
    PublishAssetService,
    PublishingDispatcher,
    PublishingProcessor,
    CommentAutoReplyService,
    CommentAutoReplyProcessor,
  ],
  exports: [PublishingService],
})
export class PublishingModule {}
