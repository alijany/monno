'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { useAiTasks } from './ai-tasks.api';
import { AiTaskSubmitForm } from './ai-tasks.component.submit-form';
import { AiTaskList } from './ai-tasks.component.task-list';

function AiTasksContent() {
  const { data, error, isLoading, refresh } = useAiTasks();

  return (
    <div className="max-w-2xl mx-auto p-4">
      <h1 className="text-lg font-semibold text-gray-800 mb-4">وظایف AI</h1>
      <AiTaskSubmitForm onSuccess={refresh} />
      <AiTaskList data={data} error={error} isLoading={isLoading} refresh={refresh} />
    </div>
  );
}

export default function AiTasksPage() {
  return (
    <ProtectedRoute>
      <AiTasksContent />
    </ProtectedRoute>
  );
}
