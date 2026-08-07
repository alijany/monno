'use client';

import { useState } from 'react';
import { IconRobot } from '@tabler/icons-react';
import { AiModelSelect, POPULAR_MODELS } from '../ai-chat/ai-chat.component.model-select';
import { useSubmitTask } from './ai-tasks.api';

interface Props {
  onSuccess: () => void;
}

export function AiTaskSubmitForm({ onSuccess }: Props) {
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState(POPULAR_MODELS[0].id);
  const { submit, isLoading } = useSubmitTask();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    const task = await submit({ prompt: prompt.trim(), model });
    if (task) {
      setPrompt('');
      onSuccess();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
      <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
        <IconRobot className="size-4" />
        ارسال وظیفه AI
      </h3>
      <div className="space-y-3">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="دستور یا سوال خود را وارد کنید..."
          rows={3}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <div className="flex items-center justify-between">
          <AiModelSelect value={model} onChange={setModel} disabled={isLoading} />
          <button
            type="submit"
            disabled={isLoading || !prompt.trim()}
            className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {isLoading ? 'در حال ارسال...' : 'ارسال وظیفه'}
          </button>
        </div>
      </div>
    </form>
  );
}
