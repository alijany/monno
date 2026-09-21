import { MikroOrmModule } from '@mikro-orm/nestjs';
import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { INSTAGRAM_MESSAGE_QUEUE } from 'src/engagement/engagement.constants';
import { OutboundHttpModule } from 'src/libs/outbound/outbound.module';
import { COMMENT_REPLY_QUEUE } from 'src/publishing/publishing.constants';
import { InstagramAccountEntity } from './instagram-account.entity';
import { InstagramAccountController } from './instagram.account.controller';
import { InstagramAccountService } from './instagram.account.service';
import { InstagramWebhookController } from './instagram.controller';
import { InstagramOAuthController } from './instagram.oauth.controller';
import { InstagramMessagingService } from './instagram.messaging.service';
import { InstagramOAuthService } from './instagram.oauth.service';
import { InstagramPublishService } from './instagram.publish.service';
import { InstagramCapabilityService } from './instagram.capability.service';
import { InstagramCommentsService } from './instagram.comments.service';

/**
 * The only code that talks to Meta (docs/engine/e2-engagement-agent.md §4).
 * Today: the agency's account connection (E4-1), the M0 webhook receiver, and
 * the publish transport.
 *
 * `InstagramPublishService` is exported without a controller of its own: since
 * E2-M5 the only way to publish is through the planner (`src/publishing/`),
 * which owns scheduling, the once-only claim and the audit trail. The M0 spike
 * route that posted straight from a config token is gone — an unaudited publish
 * path is a permanent post on a real account with no delete endpoint to undo it.
 *
 * The webhook receiver only *produces* onto `instagram-comment` and
 * `instagram-message`; who acts on either is `src/publishing/`'s and
 * `src/engagement/`'s business respectively. Importing the queue name rather
 * than the module keeps the dependency one-way and the module graph acyclic.
 */
@Module({
  imports: [
    OutboundHttpModule.forFeature(),
    AgencyModule,
    BullModule.registerQueue(
      { name: COMMENT_REPLY_QUEUE },
      { name: INSTAGRAM_MESSAGE_QUEUE },
    ),
    MikroOrmModule.forFeature([InstagramAccountEntity]),
  ],
  controllers: [
    InstagramWebhookController,
    InstagramOAuthController,
    InstagramAccountController,
  ],
  providers: [
    InstagramPublishService,
    InstagramMessagingService,
    InstagramOAuthService,
    InstagramAccountService,
    InstagramCapabilityService,
    InstagramCommentsService,
  ],
  exports: [
    InstagramAccountService,
    InstagramPublishService,
    InstagramMessagingService,
    InstagramCapabilityService,
    InstagramCommentsService,
  ],
})
export class InstagramModule {}
