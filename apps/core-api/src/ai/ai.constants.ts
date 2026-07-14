export const OPENROUTER_CLIENT = 'OPENROUTER_CLIENT';
export const AI_TASK_QUEUE = 'ai-tasks';

export enum AiChatRole {
  USER = 'user',
  ASSISTANT = 'assistant',
  SYSTEM = 'system',
}

export enum AiTaskStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum AiUsageType {
  CHAT = 'chat',
  TASK = 'task',
  /** M3 extraction-validation ground-truth labeling runs. */
  VALIDATION = 'validation',
}

export const DEFAULT_AI_MODEL = 'openai/gpt-4o-mini';
