import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@mikro-orm/nestjs';
import { EntityRepository } from '@mikro-orm/postgresql';
import { AiChatSessionEntity } from '../entities/ai-chat-session.entity';
import { AiChatMessageEntity } from '../entities/ai-chat-message.entity';
import { AiChatRole, AiUsageType, DEFAULT_AI_MODEL } from '../ai.constants';
import { AiService, AiCompletionResult, AiMessage } from '../ai.service';
import { AiUsageService } from './ai-usage.service';
import { UserEntity } from 'src/user/user.entity';

export interface CreateSessionParams {
  user: UserEntity;
  model?: string;
  title?: string;
  systemPrompt?: string;
}

@Injectable()
export class AiChatService {
  constructor(
    @InjectRepository(AiChatSessionEntity)
    private readonly sessionRepo: EntityRepository<AiChatSessionEntity>,
    @InjectRepository(AiChatMessageEntity)
    private readonly messageRepo: EntityRepository<AiChatMessageEntity>,
    private readonly aiService: AiService,
    private readonly usageService: AiUsageService,
  ) {}

  async createSession(
    params: CreateSessionParams,
  ): Promise<AiChatSessionEntity> {
    const session = this.sessionRepo.create({
      user: params.user,
      model: params.model ?? DEFAULT_AI_MODEL,
      title: params.title,
      systemPrompt: params.systemPrompt,
    });
    await this.sessionRepo.getEntityManager().persistAndFlush(session);
    return session;
  }

  async listSessions(userId: number): Promise<AiChatSessionEntity[]> {
    return this.sessionRepo.find(
      { user: { id: userId } },
      { orderBy: { created_at: 'DESC' } },
    );
  }

  async getSession(
    sessionId: number,
    userId: number,
  ): Promise<AiChatSessionEntity> {
    const session = await this.sessionRepo.findOne(
      { id: sessionId, user: { id: userId } },
      { populate: ['messages', 'messages.usage'] },
    );
    if (!session) throw new NotFoundException('Chat session not found');
    return session;
  }

  async deleteSession(sessionId: number, userId: number): Promise<void> {
    const session = await this.sessionRepo.findOne({
      id: sessionId,
      user: { id: userId },
    });
    if (!session) throw new NotFoundException('Chat session not found');
    await this.sessionRepo.getEntityManager().removeAndFlush(session);
  }

  async *streamChat(
    sessionId: number,
    userId: number,
    userContent: string,
  ): AsyncGenerator<string, void> {
    const session = await this.getSession(sessionId, userId);
    const em = this.sessionRepo.getEntityManager();

    const userMessage = this.messageRepo.create({
      session,
      role: AiChatRole.USER,
      content: userContent,
    });
    await em.persistAndFlush(userMessage);

    const historyMessages: AiMessage[] = session.messages
      .getItems()
      .filter((m) => m.id !== userMessage.id)
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    historyMessages.push({ role: 'user', content: userContent });

    const stream = this.aiService.streamComplete({
      model: session.model,
      messages: historyMessages,
      systemPrompt: session.systemPrompt,
    });

    let usageResult: AiCompletionResult | undefined;
    const iterator = stream[Symbol.asyncIterator]();

    while (true) {
      const { value, done } = await iterator.next();
      if (done) {
        usageResult = value as AiCompletionResult;
        break;
      }
      yield value as string;
    }

    const usage = await this.usageService.create({
      user: session.user,
      model: session.model,
      inputTokens: usageResult?.inputTokens ?? 0,
      outputTokens: usageResult?.outputTokens ?? 0,
      costUsd: usageResult?.costUsd ?? 0,
      type: AiUsageType.CHAT,
      refId: String(sessionId),
    });

    const assistantMessage = this.messageRepo.create({
      session,
      role: AiChatRole.ASSISTANT,
      content: usageResult?.content ?? '',
      usage,
    });
    await em.persistAndFlush(assistantMessage);

    if (!session.title) {
      session.title = userContent.slice(0, 60);
      await em.flush();
    }
  }
}
