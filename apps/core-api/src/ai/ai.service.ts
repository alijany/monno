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

export interface AiStructuredParams<T> extends AiStreamParams {
  /**
   * JSON Schema of the expected object. Sent to the model as a strict
   * `response_format`; models without native support still get plain JSON
   * mode, so keep {@link validate} as the source of truth.
   */
  schema?: Record<string, unknown>;
  /** Name for the schema in the request (defaults to `result`). */
  schemaName?: string;
  /**
   * Parse/validate the decoded JSON into `T`. Throw (e.g. from a zod parse)
   * to reject the output — the error message is fed back to the model and
   * the call is retried up to {@link maxAttempts} times.
   */
  validate?: (raw: unknown) => T;
  /** Total attempts including the first one (default 3). */
  maxAttempts?: number;
}

export interface AiStructuredResult<T> extends AiCompletionResult {
  data: T;
  /** Attempts actually spent (1 = first try succeeded). */
  attempts: number;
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

  /**
   * One-shot completion that must return a JSON object matching `schema` /
   * passing `validate`. Invalid output is retried with the parse/validation
   * error appended to the conversation; token/cost usage is accumulated
   * across attempts so callers can meter the real cost.
   */
  async completeStructured<T = unknown>(
    params: AiStructuredParams<T>,
  ): Promise<AiStructuredResult<T>> {
    const maxAttempts = Math.max(1, params.maxAttempts ?? 3);
    const messages = [...this.buildMessages(params)];
    const responseFormat = params.schema
      ? {
          type: 'json_schema',
          jsonSchema: {
            name: params.schemaName ?? 'result',
            strict: true,
            schema: params.schema,
          },
        }
      : { type: 'json_object' };

    const totals = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
    let lastError = 'unknown error';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const response = await (this.client as any).chat.send({
        chatRequest: {
          model: params.model,
          messages,
          stream: false,
          responseFormat,
        },
      });

      const content: string = response?.choices?.[0]?.message?.content ?? '';
      const usage = response?.usage ?? {};
      totals.inputTokens += usage.promptTokens ?? usage.prompt_tokens ?? 0;
      totals.outputTokens +=
        usage.completionTokens ?? usage.completion_tokens ?? 0;
      totals.costUsd += usage.cost ?? 0;

      try {
        const raw: unknown = JSON.parse(extractJsonPayload(content));
        const data = params.validate ? params.validate(raw) : (raw as T);
        return { content, ...totals, data, attempts: attempt };
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        messages.push(
          { role: 'assistant', content },
          {
            role: 'user',
            content: `The previous response was rejected: ${lastError}\nReturn ONLY a corrected JSON object.`,
          },
        );
      }
    }

    throw new Error(
      `Structured completion failed after ${maxAttempts} attempt(s): ${lastError}`,
    );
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

/**
 * Models occasionally wrap JSON in markdown fences or prose despite JSON
 * mode. Prefer a fenced block, then fall back to the outermost braces.
 */
function extractJsonPayload(content: string): string {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) return fenced[1].trim();
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start !== -1 && end > start) return content.slice(start, end + 1);
  return content.trim();
}
