import {
  Body,
  Controller,
  Get,
  Logger,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { PublishImageDto } from './dtos/publish-image.dto';
import { InstagramPublishService } from './instagram.publish.service';

/**
 * M0 spike surface for the publish path — deliberately unguarded and
 * single-account. M5 replaces this with the planner's ScheduledPostEntity +
 * role-gated agency endpoints. Do not build product features on it.
 */
@Controller('instagram/publish')
export class InstagramPublishController {
  private readonly logger = new Logger(InstagramPublishController.name);

  constructor(private readonly publishService: InstagramPublishService) {}

  @Get('limit')
  async limit() {
    return { quotaUsage: await this.publishService.getQuotaUsage() };
  }

  @Post('image')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async publishImage(@Body() dto: PublishImageDto) {
    try {
      const result = await this.publishService.publishImage(
        dto.imageUrl,
        dto.caption,
      );
      return { published: true, ...result };
    } catch (err) {
      const detail = err?.response?.data ?? err.message;
      this.logger.error(`Publish failed: ${JSON.stringify(detail)}`);
      return { published: false, error: 'publish_failed', detail };
    }
  }
}
