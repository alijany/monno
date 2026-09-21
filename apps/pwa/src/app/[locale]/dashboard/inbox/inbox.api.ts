'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  deleteFetcher,
  fetcher,
  postFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  CommentFilter,
  ConversationFilter,
  ConversationsResponse,
  InboxComment,
  InboxCommentsResponse,
  InboxPostsResponse,
  Message,
  MessagesResponse,
} from './inbox.types';

const COMMENTS_URL = '/engagement/comments';
const CONVERSATIONS_URL = '/engagement/conversations';

export function useInboxPosts() {
  return useSwrHelper(
    useSWR<InboxPostsResponse>(`${COMMENTS_URL}/posts`, fetcher),
  );
}

export function commentsKey(
  postId: number | undefined,
  filter: CommentFilter,
  page: number,
) {
  if (!postId) return null;
  const params = new URLSearchParams({
    postId: String(postId),
    filter,
    page: String(page),
    limit: '20',
  });
  return `${COMMENTS_URL}?${params}`;
}

export function useInboxComments(
  postId: number | undefined,
  filter: CommentFilter,
  page: number,
) {
  return useSwrHelper(
    useSWR<InboxCommentsResponse>(commentsKey(postId, filter, page), fetcher),
  );
}

export function useRefreshComments() {
  return useSwrMutationHelper(
    useSWRMutation(
      `${COMMENTS_URL}/refresh`,
      postFetcher<{ postId: number }, { refreshed: number }>,
    ),
  );
}

export function usePublicReply(commentId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${COMMENTS_URL}/${commentId}/replies`,
      postFetcher<{ message: string; requestKey: string }, InboxComment>,
    ),
  );
}

export function useDeleteComment(commentId: number) {
  return useSwrMutationHelper(
    useSWRMutation(`${COMMENTS_URL}/${commentId}`, (url: string) =>
      deleteFetcher<{ deleted: boolean }>(url),
    ),
  );
}

// --- direct messages --------------------------------------------------------

/** Bounded polling while the tab is visible; SWR already pauses it when hidden. */
const DM_REFRESH_INTERVAL_MS = 20_000;

export function conversationsKey(filter: ConversationFilter, page: number) {
  const params = new URLSearchParams({
    filter,
    page: String(page),
    limit: '20',
  });
  return `${CONVERSATIONS_URL}?${params}`;
}

export function useConversations(filter: ConversationFilter, page: number) {
  return useSwrHelper(
    useSWR<ConversationsResponse>(conversationsKey(filter, page), fetcher, {
      refreshInterval: DM_REFRESH_INTERVAL_MS,
    }),
  );
}

export function messagesKey(
  conversationId: number | undefined,
  page: number,
) {
  if (!conversationId) return null;
  const params = new URLSearchParams({ page: String(page), limit: '30' });
  return `${CONVERSATIONS_URL}/${conversationId}/messages?${params}`;
}

export function useConversationMessages(
  conversationId: number | undefined,
  page: number,
) {
  return useSwrHelper(
    useSWR<MessagesResponse>(messagesKey(conversationId, page), fetcher, {
      refreshInterval: DM_REFRESH_INTERVAL_MS,
    }),
  );
}

export function useSendMessage(conversationId: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${CONVERSATIONS_URL}/${conversationId}/messages`,
      postFetcher<{ message: string; requestKey: string }, Message>,
    ),
  );
}

