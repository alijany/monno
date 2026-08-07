'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { useAiStream } from '@/libs/api/api.hook.use-ai-stream';
import { useChatSessions, useChatSession, useCreateSession } from './ai-chat.api';
import { AiChatSessionList } from './ai-chat.component.session-list';
import { AiChatMessageThread } from './ai-chat.component.message-thread';
import { AiChatMessageInput } from './ai-chat.component.message-input';
import { AiModelSelect } from './ai-chat.component.model-select';
import { DEFAULT_MODEL } from './ai-chat.constants';
import type { AiChatSession } from './ai-chat.types';

function AiChatContent() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [model, setModel] = useState(DEFAULT_MODEL);

  const { data: sessions, isLoading: sessionsLoading, refresh: refreshSessions } = useChatSessions();
  const { data: session, refresh: refreshSession } = useChatSession(selectedId);
  const { submit: createSession, isLoading: isCreating } = useCreateSession();
  const { streamContent, isStreaming, startStream, resetStream } = useAiStream();

  const handleNewSession = async () => {
    const newSession = await createSession({ model });
    if (newSession) {
      await refreshSessions();
      setSelectedId(newSession.id);
      resetStream();
    }
  };

  const handleSend = async (content: string) => {
    if (!selectedId || isStreaming) return;
    await startStream(`/ai/chat/sessions/${selectedId}/stream`, { content });
    await refreshSession();
    resetStream();
  };

  const handleSelect = (s: AiChatSession) => {
    setSelectedId(s.id);
    resetStream();
  };

  const handleDelete = async (s: AiChatSession) => {
    if (selectedId === s.id) setSelectedId(null);
    await refreshSessions();
  };

  return (
    <div className="flex h-[calc(100vh-4rem)]">
      <AiChatSessionList
        sessions={sessions ?? []}
        selectedId={selectedId}
        onSelect={handleSelect}
        onNew={handleNewSession}
        onDelete={handleDelete}
        isCreating={isCreating || sessionsLoading}
      />

      <div className="flex flex-col flex-1 min-w-0">
        {selectedId ? (
          <>
            <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200">
              <h2 className="text-sm font-medium text-gray-700">
                {session?.title ?? 'مکالمه'}
              </h2>
              <AiModelSelect
                value={session?.model ?? model}
                onChange={setModel}
                disabled={isStreaming}
              />
            </div>
            <AiChatMessageThread
              messages={session?.messages ?? []}
              streamContent={streamContent}
              isStreaming={isStreaming}
            />
            <AiChatMessageInput onSend={handleSend} disabled={isStreaming} />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
            یک مکالمه را انتخاب کنید یا مکالمه جدیدی شروع کنید
          </div>
        )}
      </div>
    </div>
  );
}

export default function AiChatPage() {
  return (
    <ProtectedRoute>
      <AiChatContent />
    </ProtectedRoute>
  );
}
