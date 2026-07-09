import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@mikro-orm/nestjs';
import { EntityRepository } from '@mikro-orm/postgresql';
import { AiUsageEntity } from '../entities/ai-usage.entity';
import { AiUsageType } from '../ai.constants';
import { UserEntity } from 'src/user/user.entity';

export interface CreateUsageParams {
  user?: UserEntity;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  type: AiUsageType;
  refId?: string;
}

export interface UsageSummary {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostUsd: number;
  requestCount: number;
}

@Injectable()
export class AiUsageService {
  constructor(
    @InjectRepository(AiUsageEntity)
    private readonly repo: EntityRepository<AiUsageEntity>,
  ) {}

  async create(params: CreateUsageParams): Promise<AiUsageEntity> {
    const usage = this.repo.create({
      user: params.user,
      model: params.model,
      inputTokens: params.inputTokens,
      outputTokens: params.outputTokens,
      costUsd: params.costUsd,
      type: params.type,
      refId: params.refId,
    });
    await this.repo.getEntityManager().persistAndFlush(usage);
    return usage;
  }

  async listByUser(
    userId: number,
    limit = 50,
    offset = 0,
  ): Promise<AiUsageEntity[]> {
    return this.repo.find(
      { user: { id: userId } },
      { orderBy: { created_at: 'DESC' }, limit, offset },
    );
  }

  async listAll(limit = 100, offset = 0): Promise<AiUsageEntity[]> {
    return this.repo.find(
      {},
      { orderBy: { created_at: 'DESC' }, limit, offset, populate: ['user'] },
    );
  }

  async sumByUser(userId: number): Promise<UsageSummary> {
    const records = await this.repo.find({ user: { id: userId } });
    return records.reduce(
      (acc, r) => ({
        totalInputTokens: acc.totalInputTokens + (r.inputTokens ?? 0),
        totalOutputTokens: acc.totalOutputTokens + (r.outputTokens ?? 0),
        totalCostUsd: acc.totalCostUsd + Number(r.costUsd ?? 0),
        requestCount: acc.requestCount + 1,
      }),
      {
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalCostUsd: 0,
        requestCount: 0,
      },
    );
  }

  async sumAll(): Promise<UsageSummary> {
    const records = await this.repo.findAll();
    return records.reduce(
      (acc, r) => ({
        totalInputTokens: acc.totalInputTokens + (r.inputTokens ?? 0),
        totalOutputTokens: acc.totalOutputTokens + (r.outputTokens ?? 0),
        totalCostUsd: acc.totalCostUsd + Number(r.costUsd ?? 0),
        requestCount: acc.requestCount + 1,
      }),
      {
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalCostUsd: 0,
        requestCount: 0,
      },
    );
  }
}
