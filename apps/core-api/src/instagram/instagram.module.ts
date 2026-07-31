import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { InstagramWebhookController } from './instagram.controller';
import { InstagramOAuthController } from './instagram.oauth.controller';
import { InstagramPublishController } from './instagram.publish.controller';
import { InstagramPublishService } from './instagram.publish.service';

@Module({
  imports: [HttpModule],
  controllers: [
    InstagramWebhookController,
    InstagramOAuthController,
    InstagramPublishController,
  ],
  providers: [InstagramPublishService],
})
export class InstagramModule {}
