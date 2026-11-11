'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, Modal } from '@/ui/atoms';
import { Calendar } from '@/ui/molecules';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCalendarEvent,
  IconCircleCheckFilled,
  IconClockEdit,
  IconExternalLink,
  IconMessage2Share,
  IconPhotoUp,
  IconSend,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { calendarFns } from '@/i18n/i18n.util.calendar';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
  useDeleteScheduledPost,
  useReplacePostAsset,
  useRetryScheduledPost,
  useUpdateScheduledPost,
} from './planner.api';
import { AutoReplyFields } from './planner.component.auto-reply-fields';
import { usePlannerText } from './planner.format';
import { imageProblem, PLANNER_IMAGE_MIME } from './planner.image';
import {
  AutoReplyDraft,
  autoReplyDraftOf,
  composeInstant,
  emptyAutoReplyDraft,
  formatSlotDate,
  formatSlotDateTime,
  isEditable,
  postStatusMeta,
  PublishFailureReason,
  ScheduledPost,
  zoned,
  zonedNow,
  slotTimeValue,
  utcIso,
} from './planner.types';
import { useViewerTimeZone } from '@/i18n/i18n.hook.viewer-time-zone';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Link } from '@/i18n/i18n.navigation';

/**
 * One planned post, in full.
 *
 * The screen states what happened rather than what we hoped: a published post
 * links to the real thing on Instagram, and a failed one leads with what the
 * agency should do about it — with Meta's raw words available underneath, but
 * not in place of an answer.
 */
export function PostModal({
  post,
  boardKey,
  accountUsername,
  onClose,
  onChanged,
}: {
  post: ScheduledPost | null;
  boardKey: string;
  /** Named in the publish confirmation: this post goes out somewhere real. */
  accountUsername?: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.planner');
  const tCommon = useTranslations('common');
  const errorMessage = useApiErrorMessage();
  const { statusLabel, autoReplyIssue, imageIssue } = usePlannerText();
  const locale = useLocale();
  const tz = useViewerTimeZone();
  const { startOfDay } = calendarFns(locale);
  const [isEditing, setIsEditing] = useState(false);
  const [caption, setCaption] = useState('');
  const [day, setDay] = useState<Date>(() => zonedNow(tz));
  const [time, setTime] = useState('20:00');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  /**
   * The URL the API answered with after a replacement. The open modal renders
   * the post object it was given, which the board refresh cannot reach in
   * place — so without this the agency would be told the image was replaced
   * while still looking at the one Instagram refused.
   */
  const [replacedAssetUrl, setReplacedAssetUrl] = useState<string | null>(null);
  const [autoReply, setAutoReply] = useState<AutoReplyDraft>(() =>
    post ? autoReplyDraftOf(post) : emptyAutoReplyDraft,
  );
  const editorRef = useRef<HTMLDivElement>(null);

  const update = useUpdateScheduledPost(boardKey);
  const retry = useRetryScheduledPost(boardKey);
  const replaceAsset = useReplacePostAsset(boardKey);
  const remove = useDeleteScheduledPost(boardKey);

  // Re-seed the form whenever a different post is opened, so the previous
  // post's caption can never be saved onto this one.
  useEffect(() => {
    if (!post) return;

    setIsEditing(false);
    setConfirmingDelete(false);
    setConfirmingPublish(false);
    setReplacedAssetUrl(null);
    setShowDetail(false);
    setCaption(post.caption ?? '');
    setDay(zoned(post.scheduledAt, tz));
    setTime(slotTimeValue(post.scheduledAt, tz));
    setAutoReply(autoReplyDraftOf(post));
  }, [post, tz]);

  if (!post) return null;

  const meta = postStatusMeta[post.status];
  const editable = isEditable(post);

  /**
   * The auto-reply is editable in every state a post can be usefully in —
   * including published, which is the whole point: comments keep arriving for
   * days and a typo in the DM (or a rule that should stop) must be fixable
   * without touching the post itself. Only a withdrawn post has nothing left
   * to answer.
   */
  const canEditAutoReply = post.status !== 'canceled';

  /**
   * Only Meta refusing the media itself leaves a post where everything but the
   * file is still right. The API enforces the same pair, so an out-of-date panel
   * cannot talk it into a swap.
   */
  const canReplaceAsset =
    post.status === 'failed' && post.failureReason === 'media_unreachable';

  /**
   * Where the hint says to fix something outside this modal first, sending
   * again is the wrong-looking default: reconnecting or waiting out the daily
   * cap is what actually changes the outcome, so rescheduling leads instead.
   */
  const publishNowIsPrimary = !(
    post.failureReason === 'no_connection' ||
    post.failureReason === 'token_invalid' ||
    post.failureReason === 'quota_exceeded' ||
    post.failureReason === 'agency_suspended'
  );
  const issue = autoReplyIssue(autoReply);
  const autoReplyDirty =
    autoReply.autoReplyEnabled !== post.autoReplyEnabled ||
    autoReply.autoReplyKeyword !== (post.autoReplyKeyword ?? '') ||
    autoReply.autoReplyMessage !== (post.autoReplyMessage ?? '');

  const handleSaveAutoReply = async () => {
    if (issue) {
      toast.error(issue);
      return;
    }

    try {
      // Sent without caption or slot: on a published post those are refused by
      // the API, and this edit must not depend on them.
      await update.submit({ id: post.id, ...autoReply });
      toast.success(t('post.toasts.autoReplySaved'));
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, t('post.toasts.autoReplyFailed')));
    }
  };

  const handleSave = async () => {
    const scheduledAt = composeInstant(day, time, tz);

    if (scheduledAt.getTime() < Date.now()) {
      toast.error(t('futureSlot'));
      return;
    }

    try {
      await update.submit({
        id: post.id,
        caption: caption.trim(),
        scheduledAt: utcIso(scheduledAt),
      });
      toast.success(t('post.toasts.saved'));
      onChanged();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, t('post.toasts.saveFailed')));
    }
  };

  /**
   * "Publish now" is the whole truth about this button: it moves the slot to
   * this moment and the next dispatcher tick sends it. Confirmed first because
   * the result is a real post on a real account that this API cannot withdraw.
   */
  const handlePublishNow = async () => {
    setConfirmingPublish(false);

    try {
      await retry.submit(post.id);
      toast.success(t('post.toasts.retried'));
      onChanged();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, t('post.toasts.retryFailed')));
    }
  };

  /**
   * A new file for a post Instagram would not fetch. It replaces the image and
   * nothing else — the post stays failed, so the agency still decides when it
   * goes out.
   */
  const handleReplaceAsset = async (file: File) => {
    // The same contract compose enforces. A post that failed on its media is
    // exactly where a second unpublishable file would cost another wait.
    const issue = await imageProblem(file);

    if (issue) {
      toast.error(imageIssue(issue));
      return;
    }

    try {
      const result = await replaceAsset.submit({ id: post.id, file });
      setReplacedAssetUrl(result?.post.assetUrl ?? null);
      toast.success(t('post.toasts.imageReplaced'));
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, t('post.toasts.imageReplaceFailed')));
    }
  };

  const startRescheduling = () => {
    setIsEditing(true);
    // The editor renders on this same click, so wait for it before scrolling.
    requestAnimationFrame(() =>
      editorRef.current?.scrollIntoView({
        block: 'center',
        behavior: 'smooth',
      }),
    );
  };

  const handleDelete = async () => {
    try {
      await remove.submit(post.id);
      toast.success(t('post.toasts.removed'));
      onChanged();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, t('post.toasts.removeFailed')));
    }
  };

  return (
    <>
      <Modal isOpen={!!post} onClose={onClose} className="lg:max-w-2xl">
        <div className="flex max-h-[calc(100vh-2rem)] flex-col lg:max-h-[calc(100vh-8rem)]">
          <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
            <div className="flex items-center gap-2">
              {/* Neutral on purpose: this panel opens for a post that was
                  published days ago just as often as for a planned one, and the
                  badge beside it is what says which. */}
              <h2 className="font-bold text-slate-900">{t('post.title')}</h2>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                  meta.tone,
                )}
              >
                {statusLabel(post.status)}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tCommon('close')}
              className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <IconX className="size-5" />
            </button>
          </header>

          <div className="grow space-y-4 overflow-auto p-5">
            <div className="flex gap-4">
              {/* Served from our storage — the same URL Instagram fetches. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={replacedAssetUrl ?? post.assetUrl}
                alt=""
                className="size-24 shrink-0 rounded-2xl border border-slate-200 object-cover lg:size-32"
              />

              <div className="min-w-0 grow">
                <p className="flex items-center gap-1.5 text-sm text-slate-600">
                  <IconCalendarEvent className="size-4 text-slate-400" />
                  {post.status === 'published' && post.publishedAt
                    ? t('post.publishedAt', {
                        when: formatSlotDateTime(post.publishedAt, locale, tz),
                      })
                    : formatSlotDateTime(post.scheduledAt, locale, tz)}
                </p>

                {post.status === 'published' && (
                  <PublishedNotice permalink={post.permalink} postId={post.id} />
                )}

                {!isEditing && (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                    {post.caption?.trim() || (
                      <span className="text-slate-400">{t('noCaption')}</span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {post.status === 'failed' && post.failureReason && (
              <FailureCard
                reason={post.failureReason}
                detail={post.failureDetail}
                attempts={post.attemptCount}
                showDetail={showDetail}
                onToggleDetail={() => setShowDetail((open) => !open)}
                isReplacing={replaceAsset.isLoading}
                onReplaceAsset={handleReplaceAsset}
              />
            )}

            {isEditing && (
              <div
                ref={editorRef}
                className="space-y-4 rounded-2xl border border-slate-200 p-4"
              >
                <div>
                  <label
                    htmlFor="post-caption"
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    {t('captionLabel')}
                  </label>
                  <textarea
                    id="post-caption"
                    value={caption}
                    onChange={(event) => setCaption(event.target.value)}
                    rows={5}
                    className="w-full resize-none rounded-2xl border border-slate-200 bg-white p-3 text-sm leading-7 outline-none transition focus:border-slate-400"
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
                  <Calendar
                    selectedDates={[day]}
                    minSelectableDate={startOfDay(zonedNow(tz))}
                    onSelectDates={(dates) => setDay(dates.at(-1) ?? day)}
                  />
                  <div className="lg:w-44">
                    <Input
                      type="time"
                      label={t('timeLabel')}
                      value={time}
                      dir="ltr"
                      onChange={(event) => setTime(event.target.value)}
                    />
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      {formatSlotDate(day, locale, tz)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/*
              Editing does not include the image: a new stored object and a new
              URL under a post that may already be mid-publish is a different,
              riskier act. The one exception is a post Instagram refused to fetch,
              which offers replacement from its own failure card instead.
            */}
            {isEditing && !canReplaceAsset && (
              <p className="text-xs leading-6 text-slate-500">
                {t('post.imageNote')}
              </p>
            )}

            {canEditAutoReply && (
              <div className="space-y-3">
                <AutoReplyFields
                  value={autoReply}
                  onChange={setAutoReply}
                  isLive={post.status === 'published'}
                  sentCount={post.autoReplySentCount}
                />

                {/*
                  Its own save, appearing only once something changed. The
                  auto-reply has a different lifetime from the caption — it stays
                  editable after publish, when the save-changes button is gone —
                  so tying it to that button would strand it exactly when it
                  matters most.
                */}
                {autoReplyDirty && (
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      onClick={handleSaveAutoReply}
                      disabled={update.isLoading || !!issue}
                      className="gap-1.5"
                    >
                      <IconMessage2Share className="size-4" />
                      {update.isLoading
                        ? t('post.saving')
                        : t('post.saveAutoReply')}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/*
            Every action below belongs to a post the agency still owns. A
            published or withdrawn one has none, and an empty white bar under
            the panel reads as a row of buttons that failed to load.
          */}
          {editable && (
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-4">
              <div>
                {!confirmingDelete && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmingDelete(true)}
                    className="gap-1.5 text-slate-500 hover:text-red-600"
                  >
                    <IconTrash className="size-4" />
                    {t('post.delete')}
                  </Button>
                )}

                {confirmingDelete && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600">
                      {t('post.confirmDelete')}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirmingDelete(false)}
                      className="border-slate-200 text-slate-600"
                    >
                      {t('cancel')}
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleDelete}
                      disabled={remove.isLoading}
                      className="bg-red-600 hover:bg-red-700"
                    >
                      {remove.isLoading ? t('post.deleting') : t('post.delete')}
                    </Button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/*
                  Two honest routes out of a failure, never one. Sending again is
                  secondary wherever the hint says to fix something first —
                  reconnecting or waiting out the daily cap — because a lone filled
                  button there would read as "just press this again".
                */}
                {post.status === 'failed' && !isEditing && (
                  <Button
                    size="sm"
                    variant={publishNowIsPrimary ? 'outline' : 'primary'}
                    onClick={startRescheduling}
                    className={cn(
                      'gap-1.5',
                      publishNowIsPrimary && 'border-slate-200 text-slate-600',
                    )}
                  >
                    <IconClockEdit className="size-4" />
                    {t('post.chooseNewTime')}
                  </Button>
                )}

                {post.status === 'failed' && (
                  <Button
                    size="sm"
                    variant={publishNowIsPrimary ? 'primary' : 'outline'}
                    onClick={() => setConfirmingPublish(true)}
                    disabled={retry.isLoading}
                    className={cn(
                      'gap-1.5',
                      !publishNowIsPrimary && 'border-slate-200 text-slate-600',
                    )}
                  >
                    <IconSend className="size-4" />
                    {retry.isLoading ? t('post.retrying') : t('post.publishNow')}
                  </Button>
                )}

                {isEditing ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setIsEditing(false)}
                      className="border-slate-200 text-slate-600"
                    >
                      {t('cancel')}
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSave}
                      disabled={update.isLoading}
                    >
                      {update.isLoading ? t('post.saving') : t('post.save')}
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setIsEditing(true)}
                    className="border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    {t('post.edit')}
                  </Button>
                )}
              </div>
            </footer>
          )}
        </div>
      </Modal>

      {/*
        Publishing is immediate and cannot be withdrawn from this panel, so the
        account it lands on is named before the send, not after.
      */}
      <ConfirmModal
        isOpen={confirmingPublish}
        onClose={() => setConfirmingPublish(false)}
        onConfirm={handlePublishNow}
        title={t('post.confirmPublish.title')}
        message={t('post.confirmPublish.message', {
          account: accountUsername ? `@${accountUsername}` : '',
        })}
        confirmButtonText={t('post.confirmPublish.confirm')}
        cancelButtonText={t('cancel')}
      />
    </>
  );
}

function PublishedNotice({
  permalink,
  postId,
}: {
  permalink?: string;
  postId: number;
}) {
  const t = useTranslations('dashboard.planner.post');

  return (
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <span className="inline-flex items-center gap-1.5 text-sm text-emerald-600">
        <IconCircleCheckFilled className="size-4" />
        {t('publishedOnInstagram')}
      </span>

      {permalink ? (
        <a
          href={permalink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 underline-offset-4 hover:underline"
        >
          <IconBrandInstagram className="size-4" />
          {t('viewOnInstagram')}
          <IconExternalLink className="size-3.5" />
        </a>
      ) : (
        // The permalink read is best-effort; its absence never means the post
        // is missing, and saying so avoids a false alarm.
        <span className="text-xs text-slate-400">{t('noPermalink')}</span>
      )}

      <Link
        href={`/dashboard/inbox?tab=comments&post=${postId}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <IconMessage2Share className="size-4" aria-hidden />
        {t('manageComments')}
      </Link>
    </div>
  );
}

function FailureCard({
  reason,
  detail,
  attempts,
  showDetail,
  onToggleDetail,
  isReplacing,
  onReplaceAsset,
}: {
  reason: PublishFailureReason;
  detail?: string;
  attempts: number;
  showDetail: boolean;
  onToggleDetail: () => void;
  isReplacing: boolean;
  onReplaceAsset: (file: File) => void;
}) {
  const t = useTranslations('dashboard.planner');
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="rounded-2xl bg-red-50 p-4 text-red-800">
      <p className="flex items-start gap-2 text-sm font-semibold">
        <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
        {t(`failures.${reason}.title`)}
      </p>
      {/* Indented past the icon, which sits at the inline start in both
          directions — `pr-*` only looked right under RTL. */}
      <p className="mt-1 ps-6 text-xs leading-6">
        {t(`failures.${reason}.hint`)}
      </p>

      {/*
        The remedy for this one failure lives in the card that states it: the
        hint says the file is the problem, so the button that fixes the file is
        the next thing under the sentence — ahead of the publishing actions,
        which would otherwise send the same rejected image again.
      */}
      {reason === 'media_unreachable' && (
        <div className="mt-3 ps-6">
          <input
            ref={fileInputRef}
            type="file"
            accept={PLANNER_IMAGE_MIME}
            className="hidden"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              // Cleared so picking the same file twice still fires a change.
              event.target.value = '';
              if (picked) onReplaceAsset(picked);
            }}
          />
          <Button
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isReplacing}
            className="gap-1.5"
          >
            <IconPhotoUp className="size-4" />
            {isReplacing ? t('post.replacingImage') : t('post.replaceImage')}
          </Button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3 ps-6 text-[11px] text-red-700/80">
        <span>{t('post.attempts', { count: attempts })}</span>
        {detail && (
          <button
            type="button"
            onClick={onToggleDetail}
            className="underline underline-offset-2"
          >
            {showDetail ? t('post.hideDetail') : t('post.showDetail')}
          </button>
        )}
      </div>

      {showDetail && detail && (
        <pre
          dir="ltr"
          className="mt-2 max-h-40 overflow-auto rounded-xl bg-white/70 p-3 text-left text-[10px] leading-5 whitespace-pre-wrap text-red-900"
        >
          {detail}
        </pre>
      )}
    </div>
  );
}
