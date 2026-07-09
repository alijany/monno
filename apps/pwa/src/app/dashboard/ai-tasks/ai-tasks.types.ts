export type AiTaskStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface AiTask {
  id: number;
  prompt: string;
  model: string;
  status: AiTaskStatus;
  result?: string;
  error?: string;
  created_at: string;
  updated_at: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
  };
}

export interface SubmitTaskDto {
  prompt: string;
  model?: string;
}
