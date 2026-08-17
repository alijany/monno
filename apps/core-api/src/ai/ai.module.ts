import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import type { OpenRouter } from '@openrouter/sdk';
import { AiUsageEntity } from './entities/ai-usage.entity';
import { AiChatSessionEntity } from './entities/ai-chat-session.entity';
import { AiChatMessageEntity } from './entities/ai-chat-message.entity';
import { AiTaskEntity } from './entities/ai-task.entity';
import { AiService } from './ai.service';
import { AiUsageService } from './services/ai-usage.service';
import { AiUsageController } from './controllers/ai-usage.controller';
import { OPENROUTER_CLIENT } from './ai.constants';

/**
 * The user-facing chat and background-task surfaces are parked for this phase:
 * their controllers, services, DTOs and queue processor are removed, and only
 * `AiService`/`AiUsageService` (used by extraction validation) stay wired.
 *
 * The three entities below are still registered on purpose. They are not read
 * by any code path, but dropping them from the ORM would make the next
 * generated migration delete their tables. Keeping them leaves the schema
 * untouched, so restoring the feature is a code-only change.
 */
@Module({
  imports: [
    ConfigModule,
    MikroOrmModule.forFeature([
      AiUsageEntity,
      AiChatSessionEntity,
      AiChatMessageEntity,
      AiTaskEntity,
    ]),
  ],
  providers: [
    {
      provide: OPENROUTER_CLIENT,
      useFactory: async (config: ConfigService): Promise<OpenRouter> => {
        const { OpenRouter } = await import('@openrouter/sdk');
        return new OpenRouter({
          apiKey: config.get<string>('OPENROUTER_API_KEY', ''),
        });
      },
      inject: [ConfigService],
    },
    AiService,
    AiUsageService,
  ],
  controllers: [AiUsageController],
  exports: [AiService, AiUsageService],
})
export class AiModule {}
