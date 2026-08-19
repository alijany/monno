'use client';

import { getSelectedAgencyId } from '@/components/agency/agency.utils.selection';
import { getToken, refreshTokens } from '@/components/auth/auth.utils.tokens';
import { API_URL } from '../../../constants';

export type StreamEvent =
  | { type: 'chunk'; content: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

export async function* streamFetcher(
  url: string,
  body: unknown,
): AsyncGenerator<StreamEvent> {
  const makeRequest = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const agencyId = getSelectedAgencyId();
    if (agencyId) headers['X-Agency-Id'] = agencyId.toString();
    return fetch(`${API_URL}${url}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  };

  const token = getToken();
  let response = await makeRequest(token);

  if (response.status === 401 && token) {
    const newToken = await refreshTokens();
    if (newToken) response = await makeRequest(newToken);
  }

  if (!response.ok || !response.body) {
    yield { type: 'error', message: `Request failed: ${response.status}` };
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      try {
        const event = JSON.parse(line.slice(6)) as StreamEvent;
        yield event;
      } catch {
        // skip malformed lines
      }
    }
  }
}
