'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link, usePathname, useRouter } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import type { ApiError } from '@/libs/api/api.types.error';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconArrowLeft,
  IconArrowRight,
  IconExternalLink,
  IconInbox,
  IconRefresh,
  IconSend,
  IconTrash,
} from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import {
  Suspense,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'react-toastify';
import {
  useDeleteComment,
  useInboxComments,
  useInboxPosts,
  usePublicReply,
  useRefreshComments,
} from './inbox.api';
import {
  automationTone,
  CommentFilter,
  InboxComment,
  InboxPost,
  sendTone,
} from './inbox.types';

export default function InboxPage() {
  return (
    <Suspense fallback={null}>
      <InboxScreen />
    </Suspense>
  );
}

function InboxScreen() {
  const t = useTranslations('dashboard.inbox');
  const errorMessage = useApiErrorMessage();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const postQuery = Number(searchParams.get('post')) || undefined;
  const filter: CommentFilter =
    searchParams.get('filter') === 'needs_reply' ? 'needs_reply' : 'all';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const posts = useInboxPosts();
  const selected = useMemo(
    () => posts.data?.items.find((post) => post.scheduledPostId === postQuery),
    [postQuery, posts.data?.items],
  );
  const comments = useInboxComments(selected?.id, filter, page);
  const refreshMutation = useRefreshComments();

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set('tab', 'comments');
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) next.delete(key);
        else next.set(key, value);
      }
      router.replace(`${pathname}?${next}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const selectPost = (post: InboxPost) => {
    const list = document.getElementById('inbox-post-list');
    if (list) sessionStorage.setItem('inbox-post-scroll', String(list.scrollTop));
    setParams({ post: String(post.scheduledPostId), page: null });
  };

  const backToPosts = () => {
    setParams({ post: null, page: null });
    requestAnimationFrame(() => {
      const saved = Number(sessionStorage.getItem('inbox-post-scroll')) || 0;
      const list = document.getElementById('inbox-post-list');
      if (list) list.scrollTop = saved;
    });
  };

  const refresh = async () => {
    if (!selected) return;
    try {
      await refreshMutation.submit({ postId: selected.id });
      await Promise.all([comments.refresh(), posts.refresh()]);
      toast.success(t('refreshSuccess'));
    } catch (error) {
      toast.error(errorMessage(error, t('refreshFailed')));
    }
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto">
          <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                <IconInbox className="size-5" aria-hidden />
              </span>
              <div>
                <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                  {t('title')}
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  {t('intro')}
                </p>
              </div>
            </div>
            <div className="mt-4 border-b border-line">
              <span className="inline-flex border-b-2 border-primary px-3 py-2 text-[13px] font-semibold text-primary-700">
                {t('tabs.comments')}
              </span>
            </div>
          </header>

          <DataView
            data={posts.data}
            error={posts.error}
            isLoading={posts.isLoading}
            onRetry={posts.refresh}
            errorMessage={t('postsLoadError')}
            className="min-h-0 grow"
          >
            {!posts.data?.connected ? (
              <ConnectionNotice
                title={t('notConnectedTitle')}
                body={t('notConnectedBody')}
              />
            ) : !posts.data.commentsReady ? (
              <ConnectionNotice
                title={t('commentsUnavailableTitle')}
                body={t('commentsUnavailableBody')}
              />
            ) : posts.data.items.length === 0 ? (
              <section className="rounded-2xl border border-line bg-white p-5 text-sm leading-6 text-slate-600">
                {t('noPublishedPosts')}
              </section>
            ) : (
              <div className="grid min-h-[32rem] gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
                <PostList
                  posts={posts.data.items}
                  selected={selected}
                  onSelect={selectPost}
                  className={selected ? 'hidden lg:block' : 'block'}
                />
                <section
                  className={cn(
                    'min-w-0 rounded-2xl border border-line bg-white',
                    selected ? 'block' : 'hidden lg:block',
                  )}
                >
                  {selected ? (
                    <CommentPanel
                      post={selected}
                      filter={filter}
                      page={page}
                      data={comments.data}
                      error={comments.error}
                      isLoading={comments.isLoading}
                      isRefreshing={refreshMutation.isLoading}
                      onRefresh={refresh}
                      onRetry={comments.refresh}
                      onBack={backToPosts}
                      onFilter={(next) =>
                        setParams({ filter: next === 'all' ? null : next, page: null })
                      }
                      onPage={(next) => setParams({ page: String(next) })}
                      onChanged={async () => {
                        await Promise.all([comments.refresh(), posts.refresh()]);
                      }}
                    />
                  ) : (
                    <div className="flex min-h-[32rem] items-center justify-center p-6 text-center text-sm text-slate-500">
                      {t('selectPost')}
                    </div>
                  )}
                </section>
              </div>
            )}
          </DataView>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function ConnectionNotice({ title, body }: { title: string; body: string }) {
  const t = useTranslations('dashboard.inbox');
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">{body}</p>
      <Link
        href="/dashboard/agency/instagram"
        className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-[13px] font-semibold text-primary-ink transition hover:bg-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {t('manageConnection')}
      </Link>
    </section>
  );
}

function PostList({
  posts,
  selected,
  onSelect,
  className,
}: {
  posts: InboxPost[];
  selected?: InboxPost;
  onSelect: (post: InboxPost) => void;
  className?: string;
}) {
  const t = useTranslations('dashboard.inbox');
  const format = useFormatter();
  return (
    <section className={cn('min-h-0 overflow-hidden rounded-2xl border border-line bg-white', className)}>
      <div className="border-b border-line p-4">
        <h2 className="text-[15px] font-bold text-slate-900">{t('postsTitle')}</h2>
        <p className="mt-1 text-[12px] text-slate-500">{t('postsScope')}</p>
      </div>
      <div id="inbox-post-list" className="max-h-[calc(100vh-18rem)] divide-y divide-line overflow-auto">
        {posts.map((post) => (
          <button
            key={post.id}
            type="button"
            onClick={() => onSelect(post)}
            className={cn(
              'flex w-full min-w-0 items-center gap-3 p-3 text-start transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset',
              selected?.id === post.id && 'bg-primary-50',
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.assetUrl} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
            <span className="min-w-0 grow">
              <span className="block truncate text-[13px] font-semibold text-slate-900">
                {post.caption?.trim() || t('noCaption')}
              </span>
              <span className="mt-1 block text-[12px] text-slate-500">
                {format.dateTime(new Date(post.publishedAt), { dateStyle: 'medium' })}
              </span>
              <span className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-500">
                <span>{t('commentCount', { count: post.commentCount })}</span>
                {post.needsReplyCount > 0 && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700 ring-1 ring-amber-100">
                    {t('needsReplyCount', { count: post.needsReplyCount })}
                  </span>
                )}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function CommentPanel({
  post,
  filter,
  page,
  data,
  error,
  isLoading,
  isRefreshing,
  onRefresh,
  onRetry,
  onBack,
  onFilter,
  onPage,
  onChanged,
}: {
  post: InboxPost;
  filter: CommentFilter;
  page: number;
  data: ReturnType<typeof useInboxComments>['data'];
  error: unknown;
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  onRetry: () => void;
  onBack: () => void;
  onFilter: (filter: CommentFilter) => void;
  onPage: (page: number) => void;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations('dashboard.inbox');
  const locale = useLocale();
  const BackIcon = locale === 'fa' ? IconArrowRight : IconArrowLeft;

  return (
    <div className="flex h-full min-h-[32rem] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('backToPosts')}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
          >
            <BackIcon className="size-5" aria-hidden />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-bold text-slate-900">
              {post.caption?.trim() || t('noCaption')}
            </h2>
            {post.permalink && (
              <a
                href={post.permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:text-slate-700"
              >
                {t('viewPost')} <IconExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={onRefresh} disabled={isRefreshing} className="gap-1.5">
          <IconRefresh className={cn('size-4', isRefreshing && 'animate-spin')} aria-hidden />
          {isRefreshing ? t('refreshing') : t('refresh')}
        </Button>
      </div>

      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        {(['all', 'needs_reply'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onFilter(value)}
            className={cn(
              'min-h-10 rounded-full px-3 text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              filter === value ? 'bg-primary text-primary-ink' : 'bg-slate-50 text-slate-600 hover:bg-canvas',
            )}
          >
            {t(`filters.${value}`)}
          </button>
        ))}
        {data && <span className="ms-auto text-[12px] text-slate-500">{t('resultCount', { count: data.total })}</span>}
      </div>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        isEmpty={(result) => result.items.length === 0}
        emptyMessage={filter === 'needs_reply' ? t('emptyNeedsReply') : t('emptyComments')}
        errorMessage={t('commentsLoadError')}
        onRetry={onRetry}
        variant="inline"
        className="grow overflow-auto p-4"
      >
        <div className="space-y-3">
          {data?.items.map((comment) => (
            <CommentCard key={comment.id} comment={comment} onChanged={onChanged} />
          ))}
        </div>
        {data && (
          <Pagination
            className="mt-5"
            itemPerPage={data.limit}
            page={page}
            totalCount={data.total}
            onNavigate={(next) => {
              onPage(next);
              return '#';
            }}
          />
        )}
      </DataView>
    </div>
  );
}

function CommentCard({ comment, onChanged }: { comment: InboxComment; onChanged: () => Promise<void> }) {
  const t = useTranslations('dashboard.inbox');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const [draft, setDraft] = useState('');
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const reply = usePublicReply(comment.id);
  const remove = useDeleteComment(comment.id);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const send = async () => {
    const message = draft.trim();
    if (!message) return textarea.current?.focus();
    const key = requestKey ?? crypto.randomUUID();
    setRequestKey(key);
    try {
      await reply.submit({ message, requestKey: key });
      setDraft('');
      setRequestKey(null);
      toast.success(t('replySent'));
      await onChanged();
    } catch (error) {
      if ((error as ApiError)?.code === 'engagement.comment.reply_refused') {
        setRequestKey(null);
      }
      toast.error(errorMessage(error, t('replyFailed')));
    }
  };

  const deleteComment = async () => {
    try {
      await remove.submit();
      setConfirmDelete(false);
      toast.success(t('deleted'));
      await onChanged();
    } catch (error) {
      toast.error(errorMessage(error, t('deleteFailed')));
    }
  };

  return (
    <article className="rounded-2xl border border-line bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900" dir="ltr">
            @{comment.authorUsername ?? t('unknownAuthor')}
          </p>
          <p className="mt-1 text-[12px] text-slate-400">
            {comment.commentedAt
              ? format.dateTime(new Date(comment.commentedAt), { dateStyle: 'medium', timeStyle: 'short' })
              : t('timeUnknown')}
          </p>
        </div>
        {!comment.deleted && (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label={t('deleteComment')}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <IconTrash className="size-4" aria-hidden />
          </button>
        )}
      </div>

      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
        {comment.deleted ? <span className="text-slate-400">{t('deletedTombstone')}</span> : comment.text}
      </p>

      {comment.automation && (
        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-slate-700">{t('automation.title')}</span>
            <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1', automationTone[comment.automation.status])}>
              {t(`automation.status.${comment.automation.status}`)}
            </span>
          </div>
          {comment.automation.message ? (
            <p className="mt-2 whitespace-pre-wrap text-[12px] leading-relaxed text-slate-600">{comment.automation.message}</p>
          ) : (
            <p className="mt-2 text-[12px] text-slate-500">{t('automation.oldMessageUnknown')}</p>
          )}
        </div>
      )}

      {comment.replies.length > 0 && (
        <div className="mt-3 space-y-2 border-s-2 border-primary-200 ps-3">
          {comment.replies.map((response) => (
            <div key={response.id} className="rounded-xl bg-primary-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-slate-700">{t('publicReply')}</span>
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium ring-1', sendTone[response.sendStatus])}>
                  {t(`sendStatus.${response.sendStatus}`)}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">{response.text}</p>
            </div>
          ))}
        </div>
      )}

      {!comment.deleted && (
        <div className="mt-4">
          <label htmlFor={`reply-${comment.id}`} className="text-[13px] font-semibold text-slate-700">
            {t('replyLabel')}
          </label>
          <textarea
            ref={textarea}
            id={`reply-${comment.id}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={2200}
            placeholder={t('replyPlaceholder')}
            className="mt-2 w-full resize-y rounded-xl border border-line bg-white px-3 py-2.5 text-sm leading-6 text-slate-700 outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
          />
          <div className="mt-2 flex justify-end">
            <Button size="sm" onClick={send} disabled={reply.isLoading || !draft.trim()} className="gap-1.5">
              <IconSend className="size-4" aria-hidden />
              {reply.isLoading ? t('sending') : t('sendReply')}
            </Button>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={deleteComment}
        title={t('deleteTitle')}
        message={t('deleteMessage', { author: comment.authorUsername ? `@${comment.authorUsername}` : t('unknownAuthor') })}
        confirmButtonText={remove.isLoading ? t('deleting') : t('deleteConfirm')}
      />
    </article>
  );
}
