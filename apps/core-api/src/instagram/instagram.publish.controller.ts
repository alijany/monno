import {
  Body,
  Controller,
  Get,
  Logger,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { PublishImageDto } from './dtos/publish-image.dto';
import { InstagramPublishService } from './instagram.publish.service';

/**
 * M0 spike surface for the publish path — single-account, still reading the
 * tester token from config. M5 replaces it with the planner's
 * ScheduledPostEntity publishing through the agency's stored token.
 *
 * Admin-only since E4-1: it was unguarded, which meant anyone who found the
 * route could post to the connected Instagram account — and this API variant
 * cannot delete media (docs/e2-state.md). Do not build product features on it.
 */
@Controller('instagram/publish')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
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
