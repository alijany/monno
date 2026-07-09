import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { AI_TASK_QUEUE, AiTaskStatus, AiUsageType } from '../ai.constants';
import { AiService } from '../ai.service';
import { AiTaskService } from '../services/ai-task.service';
import { AiUsageService } from '../services/ai-usage.service';

@Processor(AI_TASK_QUEUE)
export class AiTaskProcessor {
  private readonly logger = new Logger(AiTaskProcessor.name);

  constructor(
    private readonly taskService: AiTaskService,
    private readonly aiService: AiService,
    private readonly usageService: AiUsageService,
  ) {}

  @Process()
  async handleTask(job: Job<{ taskId: number }>): Promise<void> {
    const { taskId } = job.data;
    const task = await this.taskService.findByIdInternal(taskId);
    if (!task) {
      this.logger.warn(`Task ${taskId} not found`);
      return;
    }

    await this.taskService.updateStatus(task, AiTaskStatus.PROCESSING);

    try {
      const result = await this.aiService.complete({
        model: task.model,
        messages: [{ role: 'user', content: task.prompt }],
      });

      const usage = await this.usageService.create({
        user: task.user,
        model: task.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        costUsd: result.costUsd,
        type: AiUsageType.TASK,
        refId: String(taskId),
      });

      task.usage = usage;
      await this.taskService.updateStatus(
        task,
        AiTaskStatus.COMPLETED,
        result.content,
      );
    } catch (err) {
      this.logger.error(`Task ${taskId} failed: ${err.message}`);
      await this.taskService.updateStatus(
        task,
        AiTaskStatus.FAILED,
        undefined,
        err.message,
      );
    }
  }
}
