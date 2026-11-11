'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, Modal, ToggleSwitch } from '@/ui/atoms';
import { Calendar } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconPhoto,
  IconSend,
  IconX,
} from '@tabler/icons-react';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import { calendarFns } from '@/i18n/i18n.util.calendar';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useCreateScheduledPost } from './planner.api';
import { AutoReplyFields } from './planner.component.auto-reply-fields';
import { usePlannerText } from './planner.format';
import {
  imageProblem,
  PLANNER_IMAGE_MAX_MB,
  PLANNER_IMAGE_MIME,
} from './planner.image';
import {
  AutoReplyDraft,
  autoReplyProblem,
  composeInstant,
  emptyAutoReplyDraft,
  formatSlotDate,
  formatSlotDateTime,
  nextComposeSlot,
  PlannerAccount,
  zonedNow,
  utcIso,
} from './planner.types';
import { useViewerTimeZone } from '@/i18n/i18n.hook.viewer-time-zone';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

const CAPTION_MAX = 2200;

/**
 * Compose a post: image, caption, and the slot it goes out in.
 *
 * Free-form by design — the agency writes its own words (founder, 2026-08-04).
 * Tour-linked composing with a grounded AI caption is the next slice; it is
 * deliberately absent rather than stubbed, because a caption drafted without
 * the numeric-claim guard (E2-2) could put a price we never verified into the
 * agency's own voice.
 */
export function ComposeModal({
  isOpen,
  onClose,
  boardKey,
  initialDay,
  account,
  onCreated,
}: {
  isOpen: boolean;
  onClose: () => void;
  boardKey: string;
  initialDay: Date | null;
  account: PlannerAccount;
  onCreated: () => void;
}) {
  const t = useTranslations('dashboard.planner');
  const tCommon = useTranslations('common');
  const errorMessage = useApiErrorMessage();
  const { autoReplyIssue, imageIssue } = usePlannerText();
  const locale = useLocale();
  const tz = useViewerTimeZone();
  const { startOfDay } = calendarFns(locale);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [day, setDay] = useState<Date>(() => nextComposeSlot(initialDay, tz).day);
  const [time, setTime] = useState(() => nextComposeSlot(initialDay, tz).time);
  const [publishNow, setPublishNow] = useState(false);
  const [autoReply, setAutoReply] =
    useState<AutoReplyDraft>(emptyAutoReplyDraft);
  /**
   * A day picked on the calendar was already answered by the calendar, so the
   * modal shows the slot as a line of text and opens the picker only on
   * request. Header compose has no answer yet, so it opens expanded.
   */
  const [isPickingSlot, setIsPickingSlot] = useState(!initialDay);
  /** Whether a press has already been answered with what is missing. */
  const [isBlockedShown, setIsBlockedShown] = useState(false);
  const [isDiscarding, setIsDiscarding] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLButtonElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const autoReplyRef = useRef<HTMLDivElement>(null);

  const { submit, isLoading } = useCreateScheduledPost(boardKey);

  // Reset per opening: a modal that remembers the last post's caption will
  // eventually publish it twice.
  useEffect(() => {
    if (!isOpen) return;

    const slot = nextComposeSlot(initialDay, tz);

    setFile(null);
    setCaption('');
    setDay(slot.day);
    setTime(slot.time);
    setPublishNow(false);
    setAutoReply(emptyAutoReplyDraft);
    setIsPickingSlot(!initialDay);
    setIsBlockedShown(false);
    setIsDiscarding(false);
  }, [isOpen, initialDay, tz]);

  // Object URLs are revoked as they are replaced; leaking them holds the whole
  // image in memory for the life of the tab.
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const scheduledAt = useMemo(() => composeInstant(day, time, tz), [day, time, tz]);

  const isPastSlot = !publishNow && scheduledAt.getTime() < Date.now();

  /**
   * The stored token dies after ~۶۰ روز and there is no refresh job yet
   * (deferred in E4-1), so a post planned past that date would fail at its slot
   * with nobody watching. Warn, but do not block: reconnecting fixes it, and
   * refusing the plan would be the wrong answer to a solvable problem.
   */
  const outlivesToken =
    !publishNow &&
    !!account.tokenExpiresAt &&
    scheduledAt.getTime() > new Date(account.tokenExpiresAt).getTime();

  const issue = autoReplyIssue(autoReply);

  /** Work worth a confirmation before it disappears. */
  const isDirty =
    !!file ||
    !!caption.trim() ||
    autoReply.autoReplyEnabled ||
    !!autoReply.autoReplyKeyword.trim() ||
    !!autoReply.autoReplyMessage.trim();

  /**
   * What stops this post from being saved, in the order the form asks for it.
   * Derived rather than stored, so the reason under the button disappears the
   * moment its cause is fixed, instead of accusing the agency of a problem
   * they already solved.
   */
  const blocker = !file
    ? t('compose.errors.noImage')
    : isPastSlot
      ? t('compose.pastSlot')
      : issue;

  const blocked = isBlockedShown ? blocker : null;

  /**
   * The file is judged against Instagram's own limits here, not at the
   * publishing slot: nothing between this modal and Meta's fetcher changes the
   * bytes, so an image the contract refuses is a post that fails days later
   * with the agency no longer watching. Only a publishable file gets a preview.
   */
  const pickFile = async (picked: File) => {
    const issue = await imageProblem(picked);

    if (issue) {
      toast.error(imageIssue(issue));
      return;
    }

    setFile(picked);
  };

  const reveal = (node: HTMLElement | null | undefined) => {
    node?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    node?.focus();
  };

  /**
   * The press is what explains what is missing, so it stays live: it shows the
   * reason next to the action and then takes the agency to the control that
   * fixes it. A disabled button explains nothing, and its explanation used to
   * sit far enough up the form to be off-screen on a phone.
   */
  const handleSubmit = async () => {
    if (!file) {
      setIsBlockedShown(true);
      reveal(imageRef.current);
      return;
    }

    if (isPastSlot) {
      setIsBlockedShown(true);
      setIsPickingSlot(true);
      // The time input may only exist once that state lands.
      requestAnimationFrame(() =>
        reveal(
          slotRef.current?.querySelector<HTMLInputElement>(
            'input[type="time"]',
          ) ?? slotRef.current,
        ),
      );
      return;
    }

    if (issue) {
      setIsBlockedShown(true);
      reveal(
        autoReplyRef.current?.querySelector<HTMLElement>(
          autoReplyProblem(autoReply) === 'keyword' ? 'input' : 'textarea',
        ) ?? autoReplyRef.current,
      );
      return;
    }

    try {
      await submit({
        file,
        caption: caption.trim() || undefined,
        scheduledAt: publishNow ? undefined : utcIso(scheduledAt),
        publishNow,
        autoReply,
      });

      toast.success(
        publishNow
          ? t('compose.publishedNow')
          : t('compose.scheduled', {
              date: formatSlotDate(scheduledAt, locale, tz),
            }),
      );
      onCreated();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, t('compose.errors.saveFailed')));
    }
  };

  /**
   * Escape and a backdrop click are one keystroke away from a written caption,
   * and the modal keeps nothing — so every dismissal asks first once there is
   * something to lose. An untouched compose still closes on the first try.
   */
  const requestClose = () => {
    if (isDirty) {
      setIsDiscarding(true);
      return;
    }

    onClose();
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={requestClose} className="lg:max-w-3xl">
        <div className="flex max-h-[calc(100vh-2rem)] flex-col lg:max-h-[calc(100vh-8rem)]">
          <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
            <div>
              <h2 className="font-bold text-slate-900">{t('compose.title')}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {t.rich('compose.publishingTo', {
                  // Optional on the board, though a connected account always has
                  // one — an empty handle is better than the word "undefined".
                  username: account.username ?? '',
                  // The handle is Latin either way, so it keeps its own direction
                  // inside a Persian sentence.
                  account: (chunks) => (
                    <span dir="ltr" className="font-medium">
                      {chunks}
                    </span>
                  ),
                })}
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={tCommon('close')}
              className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <IconX className="size-5" />
            </button>
          </header>

          <div className="grow space-y-5 overflow-auto p-5">
            <div className="grid gap-5 lg:grid-cols-2">
              {/* --- image --- */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  {t('compose.imageLabel')}
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={PLANNER_IMAGE_MIME}
                  className="hidden"
                  onChange={(event) => {
                    const picked = event.target.files?.[0];
                    // Cleared so re-picking the same file still fires a change
                    // after it was refused.
                    event.target.value = '';
                    if (picked) void pickFile(picked);
                  }}
                />

                <button
                  ref={imageRef}
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    'flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 transition hover:border-slate-300',
                    previewUrl && 'border-solid border-slate-200',
                  )}
                >
                  {previewUrl ? (
                    // Blob preview of the user's own file; next/image adds nothing here.
                    // `contain`, not `cover`: Instagram publishes the file as it
                    // is, so a preview that crops a wide photo to a square shows
                    // the agency a post that will never exist.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt={t('compose.imageAlt')}
                      className="size-full object-contain"
                    />
                  ) : (
                    <span className="flex flex-col items-center gap-2 p-6 text-center text-sm text-slate-500">
                      <IconPhoto className="size-8 text-slate-300" />
                      {t('compose.pickImage')}
                      <span className="text-xs text-slate-400">
                        {t('compose.imageHint', { size: PLANNER_IMAGE_MAX_MB })}
                      </span>
                    </span>
                  )}
                </button>

                {file && (
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="mt-2 text-xs text-slate-500 underline-offset-2 hover:underline"
                  >
                    {t('compose.removeImage')}
                  </button>
                )}
              </div>

              {/* --- caption --- */}
              <div className="flex flex-col">
                <div className="mb-2 flex items-center justify-between">
                  <label
                    htmlFor="planner-caption"
                    className="text-sm font-medium text-slate-700"
                  >
                    {t('captionLabel')}
                  </label>
                  <span
                    className={cn(
                      'text-xs tabular-nums',
                      caption.length > CAPTION_MAX
                        ? 'text-red-600'
                        : 'text-slate-400',
                    )}
                  >
                    {t('compose.captionCounter', {
                      count: caption.length,
                      max: CAPTION_MAX,
                    })}
                  </span>
                </div>

                <textarea
                  id="planner-caption"
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  rows={9}
                  placeholder={t('compose.captionPlaceholder')}
                  className="w-full grow resize-none rounded-2xl border border-slate-200 bg-white p-3 text-sm leading-7 outline-none transition focus:border-slate-400"
                />
              </div>
            </div>

            {/* --- when --- */}
            <div
              ref={slotRef}
              className="rounded-2xl border border-slate-200 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <IconCalendarEvent className="size-5 text-slate-400" />
                  {t('compose.whenLabel')}
                </span>
                <ToggleSwitch
                  label={t('compose.publishNow')}
                  labelClass="text-sm text-slate-600"
                  checked={publishNow}
                  onChange={setPublishNow}
                  size="sm"
                />
              </div>

              {/*
                A day chosen on the board is not asked for a second time: the slot
                reads as one line, and the full calendar is one press away for the
                agency that wants to move it.
              */}
              {!publishNow && !isPickingSlot && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-slate-700">
                    {formatSlotDateTime(scheduledAt, locale, tz)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPickingSlot(true)}
                    className="border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    {t('compose.changeSlot')}
                  </Button>
                </div>
              )}

              {!publishNow && isPickingSlot && (
                <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
                  <Calendar
                    selectedDates={[day]}
                    minSelectableDate={startOfDay(zonedNow(tz))}
                    // Deselecting the only chosen day would leave the post with no
                    // slot at all, so the last pick simply stands.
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
                    {/*
                      The native control renders in the browser's own convention —
                      on some it is a 12-hour AM/PM box inside an otherwise
                      24-hour Persian planner. Echoing the resolved slot in the
                      app's own formatting settles which hour was actually chosen.
                    */}
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      {formatSlotDateTime(scheduledAt, locale, tz)}
                    </p>
                  </div>
                </div>
              )}

              {isPastSlot && !blocked && (
                <Warning text={t('compose.pastSlot')} />
              )}

              {outlivesToken && <Warning text={t('compose.tokenExpires')} />}
            </div>

            {/*
              Placed after the slot, not beside the caption: the agency writes the
              post first and only then decides what happens under it. Off by
              default — a post that DMs strangers must be an explicit choice.
            */}
            <div ref={autoReplyRef}>
              <AutoReplyFields value={autoReply} onChange={setAutoReply} />
            </div>
          </div>

          {/*
            The slot and the one consequence that cannot be undone sit with the
            button that commits them, so neither can be scrolled out of sight on a
            phone — which is exactly where they were before.
          */}
          <footer className="shrink-0 space-y-3 border-t border-slate-200 bg-white px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <IconCalendarEvent className="size-4 text-slate-400" />
                {publishNow
                  ? t('compose.summaryNow')
                  : formatSlotDateTime(scheduledAt, locale, tz)}
              </span>
              <span className="flex items-start gap-1.5 text-slate-500">
                <IconAlertTriangle className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                {t('compose.oneWayNote')}
              </span>
            </div>

            {blocked && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-red-50 p-2.5 text-xs leading-5 text-red-700"
              >
                <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
                {blocked}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                onClick={requestClose}
                className="border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                {t('cancel')}
              </Button>
              {/*
                Live even when the post is not ready: the press is what explains
                what is missing, and a dead button explains nothing.
              */}
              <Button
                onClick={handleSubmit}
                disabled={isLoading}
                className="gap-2"
              >
                <IconSend className="size-4" />
                {isLoading
                  ? t('compose.submitting')
                  : publishNow
                    ? t('compose.publish')
                    : t('compose.schedule')}
              </Button>
            </div>
          </footer>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={isDiscarding}
        onClose={() => setIsDiscarding(false)}
        onConfirm={() => {
          setIsDiscarding(false);
          onClose();
        }}
        title={t('compose.discard.title')}
        message={t('compose.discard.message')}
        confirmButtonText={t('compose.discard.confirm')}
        cancelButtonText={t('compose.discard.cancel')}
      />
    </>
  );
}

function Warning({ text }: { text: string }) {
  return (
    <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
      <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
      {text}
    </p>
  );
}
