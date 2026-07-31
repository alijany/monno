import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Logger,
  Post,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Controller('instagram/webhook')
export class InstagramWebhookController {
  private readonly logger = new Logger(InstagramWebhookController.name);

  constructor(private readonly configService: ConfigService) {}

  @Get()
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.challenge') challenge: string,
    @Query('hub.verify_token') verifyToken: string,
  ): string {
    const expected = this.configService.get<string>(
      'INSTAGRAM_WEBHOOK_VERIFY_TOKEN',
    );

    if (mode === 'subscribe' && verifyToken === expected) {
      return challenge;
    }

    throw new ForbiddenException('Webhook verification failed');
  }

  @Post()
  @HttpCode(200)
  receive(@Body() body: unknown) {
    // M0 spike: log only, to confirm events arrive. Idempotent ingestion into
    // Conversation/Message entities is M1 (see docs/e2-state.md).
    this.logger.log(`Instagram webhook event: ${JSON.stringify(body)}`);
    return { received: true };
  }
}
