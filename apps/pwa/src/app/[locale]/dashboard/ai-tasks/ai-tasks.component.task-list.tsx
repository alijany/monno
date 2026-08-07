'use client';

import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { DataView } from '@/ui/molecules';
import type { AiTask, AiTaskStatus } from './ai-tasks.types';

const STATUS_LABELS: Record<AiTaskStatus, string> = {
  pending: 'در انتظار',
  processing: 'در حال پردازش',
  completed: 'تکمیل شده',
  failed: 'ناموفق',
};

const STATUS_COLORS: Record<AiTaskStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  processing: 'bg-blue-100 text-blue-700 animate-pulse',
  completed: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
};

interface TaskCardProps {
  task: AiTask;
}

function TaskCard({ task }: TaskCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-start justify-between gap-3 mb-2">
        <p className="text-sm text-gray-700 line-clamp-2 flex-1">{task.prompt}</p>
        <span className={`text-xs px-2 py-1 rounded-full shrink-0 ${STATUS_COLORS[task.status]}`}>
          {STATUS_LABELS[task.status]}
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs text-gray-400">
        <span>{task.model}</span>
        {task.usage && (
          <span>
            {task.usage.inputTokens + task.usage.outputTokens} توکن
            {task.usage.costUsd > 0 && ` · $${task.usage.costUsd.toFixed(6)}`}
          </span>
        )}
      </div>
      {task.status === 'completed' && task.result && (
        <div className="mt-3">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-blue-600 hover:underline"
          >
            {expanded ? 'پنهان کردن نتیجه' : 'نمایش نتیجه'}
          </button>
          {expanded && (
            <div className="mt-2 p-3 bg-gray-50 rounded-lg text-sm">
              <div className="prose prose-sm max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{task.result}</ReactMarkdown>
              </div>
            </div>
          )}
        </div>
      )}
      {task.status === 'failed' && task.error && (
        <p className="mt-2 text-xs text-red-500">{task.error}</p>
      )}
    </div>
  );
}

interface Props {
  data: AiTask[] | undefined;
  error: unknown;
  isLoading: boolean;
  refresh: () => void;
}

export function AiTaskList({ data, error, isLoading, refresh }: Props) {
  return (
    <DataView
      data={data}
      error={error}
      isLoading={isLoading}
      isEmpty={(d) => !d?.length}
      emptyMessage="هنوز هیچ وظیفه‌ای ارسال نشده است"
      onRetry={refresh}
    >
      <div className="space-y-3">
        {data?.map((task) => <TaskCard key={task.id} task={task} />)}
      </div>
    </DataView>
  );
}
