import { HttpModule } from '@nestjs/axios';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { InstagramAccountEntity } from './instagram-account.entity';
import { InstagramAccountController } from './instagram.account.controller';
import { InstagramAccountService } from './instagram.account.service';
import { InstagramWebhookController } from './instagram.controller';
import { InstagramOAuthController } from './instagram.oauth.controller';
import { InstagramOAuthService } from './instagram.oauth.service';
import { InstagramPublishController } from './instagram.publish.controller';
import { InstagramPublishService } from './instagram.publish.service';

/**
 * The only code that talks to Meta (docs/engine/e2-engagement-agent.md §4).
 * Today: the agency's account connection (E4-1) plus the M0 webhook receiver
 * and publish spike. M5 adds the planner's publish path on top of the stored
 * per-agency token.
 */
@Module({
  imports: [
    HttpModule,
    AgencyModule,
    MikroOrmModule.forFeature([InstagramAccountEntity]),
  ],
  controllers: [
    InstagramWebhookController,
    InstagramOAuthController,
    InstagramAccountController,
    InstagramPublishController,
  ],
  providers: [
    InstagramPublishService,
    InstagramOAuthService,
    InstagramAccountService,
  ],
  exports: [InstagramAccountService],
})
export class InstagramModule {}
