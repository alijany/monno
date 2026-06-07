import { Inject, Injectable } from '@nestjs/common';
import type { OpenRouter } from '@openrouter/sdk';
import { OPENROUTER_CLIENT } from './ai.constants';

export interface AiMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AiCompletionResult {
  content: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface AiStreamParams {
  model: string;
  messages: AiMessage[];
  systemPrompt?: string;
}

@Injectable()
export class AiService {
  constructor(@Inject(OPENROUTER_CLIENT) private readonly client: OpenRouter) {}

  private buildMessages(params: AiStreamParams): AiMessage[] {
    if (params.systemPrompt) {
      return [
        { role: 'system', content: params.systemPrompt },
        ...params.messages,
      ];
    }
    return params.messages;
  }

  async complete(params: AiStreamParams): Promise<AiCompletionResult> {
    const response = await (this.client as any).chat.send({
      chatRequest: {
        model: params.model,
        messages: this.buildMessages(params),
        stream: false,
      },
    });

    const content = response?.choices?.[0]?.message?.content ?? '';
    const usage = response?.usage ?? {};

    return {
      content,
      inputTokens: usage.promptTokens ?? usage.prompt_tokens ?? 0,
      outputTokens: usage.completionTokens ?? usage.completion_tokens ?? 0,
      costUsd: usage.cost ?? 0,
    };
  }

  async *streamComplete(
    params: AiStreamParams,
  ): AsyncGenerator<string, AiCompletionResult> {
    const stream = await (this.client as any).chat.send({
      chatRequest: {
        model: params.model,
        messages: this.buildMessages(params),
        stream: true,
      },
    });

    let fullContent = '';
    let lastUsage: AiCompletionResult = {
      content: '',
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };

    for await (const chunk of stream) {
      const token: string = chunk?.choices?.[0]?.delta?.content ?? '';
      if (token) {
        fullContent += token;
        yield token;
      }

      if (chunk?.usage) {
        lastUsage = {
          content: fullContent,
          inputTokens:
            chunk.usage.promptTokens ?? chunk.usage.prompt_tokens ?? 0,
          outputTokens:
            chunk.usage.completionTokens ?? chunk.usage.completion_tokens ?? 0,
          costUsd: chunk.usage.cost ?? 0,
        };
      }
    }

    lastUsage.content = fullContent;
    return lastUsage;
  }
}
