import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@mikro-orm/nestjs';
import { EntityRepository } from '@mikro-orm/postgresql';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { AiTaskEntity } from '../entities/ai-task.entity';
import { AiTaskStatus, AI_TASK_QUEUE, DEFAULT_AI_MODEL } from '../ai.constants';
import { UserEntity } from 'src/user/user.entity';

export interface SubmitTaskParams {
  user: UserEntity;
  prompt: string;
  model?: string;
}

@Injectable()
export class AiTaskService {
  constructor(
    @InjectRepository(AiTaskEntity)
    private readonly repo: EntityRepository<AiTaskEntity>,
    @InjectQueue(AI_TASK_QUEUE) private readonly queue: Queue,
  ) {}

  async submit(params: SubmitTaskParams): Promise<AiTaskEntity> {
    const task = this.repo.create({
      user: params.user,
      prompt: params.prompt,
      model: params.model ?? DEFAULT_AI_MODEL,
      status: AiTaskStatus.PENDING,
    });
    await this.repo.getEntityManager().persistAndFlush(task);
    await this.queue.add({ taskId: task.id });
    return task;
  }

  async getTask(taskId: number, userId: number): Promise<AiTaskEntity> {
    const task = await this.repo.findOne(
      { id: taskId, user: { id: userId } },
      { populate: ['usage'] },
    );
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  async listTasks(
    userId: number,
    limit = 20,
    offset = 0,
  ): Promise<AiTaskEntity[]> {
    return this.repo.find(
      { user: { id: userId } },
      { orderBy: { created_at: 'DESC' }, limit, offset },
    );
  }

  async findByIdInternal(taskId: number): Promise<AiTaskEntity | null> {
    return this.repo.findOne({ id: taskId }, { populate: ['user', 'usage'] });
  }

  async updateStatus(
    task: AiTaskEntity,
    status: AiTaskStatus,
    result?: string,
    error?: string,
  ): Promise<void> {
    task.status = status;
    if (result !== undefined) task.result = result;
    if (error !== undefined) task.error = error;
    await this.repo.getEntityManager().flush();
  }
}
