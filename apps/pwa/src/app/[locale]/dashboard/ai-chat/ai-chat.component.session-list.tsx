'use client';

import { IconMessagePlus, IconTrash } from '@tabler/icons-react';
import type { AiChatSession } from './ai-chat.types';

interface Props {
  sessions: AiChatSession[];
  selectedId: number | null;
  onSelect: (session: AiChatSession) => void;
  onNew: () => void;
  onDelete: (session: AiChatSession) => void;
  isCreating?: boolean;
}

export function AiChatSessionList({ sessions, selectedId, onSelect, onNew, onDelete, isCreating }: Props) {
  return (
    <div className="flex flex-col h-full border-r border-gray-200 w-64 shrink-0">
      <div className="p-3 border-b border-gray-200">
        <button
          onClick={onNew}
          disabled={isCreating}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          <IconMessagePlus className="size-4" />
          مکالمه جدید
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {sessions.map((session) => (
          <div
            key={session.id}
            onClick={() => onSelect(session)}
            className={`group flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-gray-100 ${
              selectedId === session.id ? 'bg-blue-50 border-r-2 border-blue-500' : ''
            }`}
          >
            <span className="text-sm truncate flex-1">
              {session.title ?? 'مکالمه بدون عنوان'}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(session); }}
              className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 p-1"
            >
              <IconTrash className="size-3.5" />
            </button>
          </div>
        ))}
        {sessions.length === 0 && (
          <p className="text-center text-gray-400 text-sm p-4">مکالمه‌ای وجود ندارد</p>
        )}
      </div>
    </div>
  );
}
