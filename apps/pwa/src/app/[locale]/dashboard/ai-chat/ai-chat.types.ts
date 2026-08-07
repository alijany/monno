export interface AiChatSession {
  id: number;
  model: string;
  title?: string;
  systemPrompt?: string;
  created_at: string;
  updated_at: string;
}

export interface AiChatMessage {
  id: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
  };
}

export interface AiChatSessionWithMessages extends AiChatSession {
  messages: AiChatMessage[];
}

export interface CreateSessionDto {
  model?: string;
  title?: string;
  systemPrompt?: string;
}

export interface SendMessageDto {
  content: string;
}
