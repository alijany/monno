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
  InboxComment,
  InboxCommentsResponse,
  InboxPostsResponse,
} from './inbox.types';

const COMMENTS_URL = '/engagement/comments';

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

