import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { BullModule } from '@nestjs/bull';
import type { OpenRouter } from '@openrouter/sdk';
import { AiUsageEntity } from './entities/ai-usage.entity';
import { AiChatSessionEntity } from './entities/ai-chat-session.entity';
import { AiChatMessageEntity } from './entities/ai-chat-message.entity';
import { AiTaskEntity } from './entities/ai-task.entity';
import { AiService } from './ai.service';
import { AiUsageService } from './services/ai-usage.service';
import { AiChatService } from './services/ai-chat.service';
import { AiTaskService } from './services/ai-task.service';
import { AiTaskProcessor } from './processors/ai-task.processor';
import { AiChatController } from './controllers/ai-chat.controller';
import { AiTaskController } from './controllers/ai-task.controller';
import { AiUsageController } from './controllers/ai-usage.controller';
import { OPENROUTER_CLIENT, AI_TASK_QUEUE } from './ai.constants';

@Module({
  imports: [
    ConfigModule,
    MikroOrmModule.forFeature([
      AiUsageEntity,
      AiChatSessionEntity,
      AiChatMessageEntity,
      AiTaskEntity,
    ]),
    BullModule.registerQueue({ name: AI_TASK_QUEUE }),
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
    AiChatService,
    AiTaskService,
    AiTaskProcessor,
  ],
  controllers: [AiChatController, AiTaskController, AiUsageController],
  exports: [AiService, AiUsageService],
})
export class AiModule {}
