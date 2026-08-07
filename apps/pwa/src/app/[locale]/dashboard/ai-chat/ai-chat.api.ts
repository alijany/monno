import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import { fetcher, postFetcher, deleteFetcher } from '@/libs/api/api.util.fetcher';
import { useSwrHelper, useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import type { AiChatSession, AiChatSessionWithMessages, CreateSessionDto } from './ai-chat.types';

export function useChatSessions() {
  const swr = useSWR<AiChatSession[]>('/ai/chat/sessions', fetcher);
  return useSwrHelper(swr);
}

export function useChatSession(id: number | null) {
  const swr = useSWR<AiChatSessionWithMessages>(id ? `/ai/chat/sessions/${id}` : null, fetcher);
  return useSwrHelper(swr);
}

export function useCreateSession() {
  const mutation = useSWRMutation('/ai/chat/sessions', postFetcher<CreateSessionDto, AiChatSession>);
  return useSwrMutationHelper(mutation);
}

export function useDeleteSession(id: number) {
  const mutation = useSWRMutation(`/ai/chat/sessions/${id}`, () =>
    deleteFetcher<void>(`/ai/chat/sessions/${id}`),
  );
  return useSwrMutationHelper(mutation);
}
