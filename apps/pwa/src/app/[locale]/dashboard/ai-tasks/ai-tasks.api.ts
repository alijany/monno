import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import { useSwrHelper, useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import type { AiTask, SubmitTaskDto } from './ai-tasks.types';

export function useAiTasks() {
  const swr = useSWR<AiTask[]>('/ai/tasks', fetcher, { refreshInterval: 5000 });
  return useSwrHelper(swr);
}

export function useAiTask(id: number | null) {
  const swr = useSWR<AiTask>(
    id ? `/ai/tasks/${id}` : null,
    fetcher,
    { refreshInterval: (data) => (data?.status === 'pending' || data?.status === 'processing' ? 3000 : 0) },
  );
  return useSwrHelper(swr);
}

export function useSubmitTask() {
  const mutation = useSWRMutation('/ai/tasks', postFetcher<SubmitTaskDto, AiTask>);
  return useSwrMutationHelper(mutation);
}
