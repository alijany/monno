'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  deleteFetcher,
  fetcher,
  formDataFetcher,
  patchFetcher,
  postFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AutoReplyDraft,
  CreateScheduledPostPayload,
  PlannerBoard,
  ScheduledPost,
  utcIso,
} from './planner.types';

const POSTS_URL = '/publishing/posts';

/**
 * The calendar window is part of the key, so moving between months is an
 * ordinary SWR fetch with its own cache entry — and every mutation below is
 * keyed on the *same* string, which is what makes one successful compose
 * refresh the month it landed in.
 *
 * The bounds go through {@link utcIso}, never `.toISOString()`: they arrive here
 * as `TZDate`s, whose `toISOString()` emits a `+03:30` offset that a query
 * string decodes into a space.
 */
export function plannerKey(from: Date, to: Date): string {
  const params = new URLSearchParams({ from: utcIso(from), to: utcIso(to) });
  return `${POSTS_URL}?${params}`;
}

export function usePlannerBoard(from: Date, to: Date) {
  const swr = useSWR<PlannerBoard>(
    plannerKey(from, to),
    fetcher,
    // Every month change is a new key, and without this the calendar the agency
    // is looking at is replaced by a skeleton — grid, month arrows and "new
    // post" all gone until the next month answers. Keeping the previous month
    // on screen turns navigation into an update; `isValidating` is what says a
    // fresher month is on its way, and `my-tours.api.ts` makes the same trade.
    { keepPreviousData: true },
  );

  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}

/**
 * Compose. Multipart because the image travels with the plan: Instagram fetches
 * media from a URL of ours, so the file has to be stored before the post can
 * exist at all.
 */
export function useCreateScheduledPost(boardKey: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      boardKey,
      (_key: string, { arg }: { arg: CreateScheduledPostPayload }) => {
        const form = new FormData();
        form.append('file', arg.file);
        if (arg.caption) form.append('caption', arg.caption);
        if (arg.scheduledAt) form.append('scheduledAt', arg.scheduledAt);
        if (arg.publishNow) form.append('publishNow', 'true');

        // Only sent when armed: an un-armed post has nothing to say about
        // comments, and posting empty strings would store a rule that reads as
        // half-configured in the panel.
        if (arg.autoReply?.autoReplyEnabled) {
          form.append('autoReplyEnabled', 'true');
          form.append('autoReplyKeyword', arg.autoReply.autoReplyKeyword);
          form.append('autoReplyMessage', arg.autoReply.autoReplyMessage);
        }

        return formDataFetcher<{ post: ScheduledPost }>(POSTS_URL, {
          arg: form,
        });
      },
    ),
  );
}

/**
 * Edit a post. The caption/slot half is only accepted before publish; the
 * auto-reply half stays editable for the life of the post, which is why the
 * post modal can send it on its own.
 */
export function useUpdateScheduledPost(boardKey: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      boardKey,
      (
        _key: string,
        options: {
          arg: {
            id: number;
            caption?: string;
            scheduledAt?: string;
          } & Partial<AutoReplyDraft>,
        },
      ) => {
        const { id, ...body } = options.arg;
        return patchFetcher<typeof body, { post: ScheduledPost }>(
          `${POSTS_URL}/${id}`,
          { arg: body },
        );
      },
    ),
  );
}

/**
 * Give a post whose image Instagram refused a different one. Multipart like
 * compose, and keyed on the same board string so the calendar shows the new
 * image without a second cache to keep in step.
 *
 * Replacing does not publish anything: the post stays failed until the agency
 * chooses to send it.
 */
export function useReplacePostAsset(boardKey: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      boardKey,
      (_key: string, { arg }: { arg: { id: number; file: File } }) => {
        const form = new FormData();
        form.append('file', arg.file);

        return formDataFetcher<{ post: ScheduledPost }>(
          `${POSTS_URL}/${arg.id}/asset`,
          { arg: form },
        );
      },
    ),
  );
}

/** Re-arm a failed post. Its own call because it is its own decision. */
export function useRetryScheduledPost(boardKey: string) {
  return useSwrMutationHelper(
    useSWRMutation(boardKey, (_key: string, { arg }: { arg: number }) =>
      postFetcher<Record<string, never>, { post: ScheduledPost }>(
        `${POSTS_URL}/${arg}/retry`,
        { arg: {} },
      ),
    ),
  );
}

export function useDeleteScheduledPost(boardKey: string) {
  return useSwrMutationHelper(
    useSWRMutation(boardKey, (_key: string, { arg }: { arg: number }) =>
      deleteFetcher<{ removed: boolean }>(`${POSTS_URL}/${arg}`),
    ),
  );
}
