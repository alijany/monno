'use client';

import { useState, useCallback } from 'react';
import { streamFetcher } from './api.util.stream-fetcher';

export interface UseAiStreamResult {
  streamContent: string;
  isStreaming: boolean;
  streamError: string | null;
  startStream: (url: string, body: unknown) => Promise<void>;
  resetStream: () => void;
}

export function useAiStream(): UseAiStreamResult {
  const [streamContent, setStreamContent] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const startStream = useCallback(async (url: string, body: unknown) => {
    setStreamContent('');
    setStreamError(null);
    setIsStreaming(true);

    try {
      for await (const event of streamFetcher(url, body)) {
        if (event.type === 'chunk') {
          setStreamContent((prev) => prev + event.content);
        } else if (event.type === 'error') {
          setStreamError(event.message);
          break;
        }
      }
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Streaming failed');
    } finally {
      setIsStreaming(false);
    }
  }, []);

  const resetStream = useCallback(() => {
    setStreamContent('');
    setStreamError(null);
    setIsStreaming(false);
  }, []);

  return { streamContent, isStreaming, streamError, startStream, resetStream };
}
