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
import { calendarFns } from '@/i18n/i18n.util.calendar';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useCreateScheduledPost } from './planner.api';
import { AutoReplyFields } from './planner.component.auto-reply-fields';
import { usePlannerText } from './planner.format';
import {
  AutoReplyDraft,
  composeInstant,
  emptyAutoReplyDraft,
  formatTehranDate,
  PlannerAccount,
  tehranNow,
  utcIso,
} from './planner.types';

const CAPTION_MAX = 2200;
const MAX_MEGABYTES = 8;
const MAX_BYTES = MAX_MEGABYTES * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png'];

/** A sensible hour to plan for rather than "right now, but tomorrow". */
const DEFAULT_TIME = '20:00';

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
  const { autoReplyIssue } = usePlannerText();
  const locale = useLocale();
  const { startOfDay } = calendarFns(locale);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [day, setDay] = useState<Date>(() => initialDay ?? tehranNow());
  const [time, setTime] = useState(DEFAULT_TIME);
  const [publishNow, setPublishNow] = useState(false);
  const [autoReply, setAutoReply] =
    useState<AutoReplyDraft>(emptyAutoReplyDraft);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { submit, isLoading } = useCreateScheduledPost(boardKey);

  // Reset per opening: a modal that remembers the last post's caption will
  // eventually publish it twice.
  useEffect(() => {
    if (!isOpen) return;

    setFile(null);
    setCaption('');
    setDay(initialDay ?? tehranNow());
    setTime(DEFAULT_TIME);
    setPublishNow(false);
    setAutoReply(emptyAutoReplyDraft);
  }, [isOpen, initialDay]);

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

  const scheduledAt = useMemo(() => composeInstant(day, time), [day, time]);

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

  const pickFile = (files: FileList | null) => {
    const picked = files?.[0];
    if (!picked) return;

    if (!ACCEPTED.includes(picked.type)) {
      toast.error(t('compose.errors.badType'));
      return;
    }

    if (picked.size > MAX_BYTES) {
      toast.error(t('compose.errors.tooLarge', { size: MAX_MEGABYTES }));
      return;
    }

    setFile(picked);
  };

  const handleSubmit = async () => {
    if (!file) {
      toast.error(t('compose.errors.noImage'));
      return;
    }

    if (isPastSlot) {
      toast.error(t('futureSlot'));
      return;
    }

    if (issue) {
      toast.error(issue);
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
              date: formatTehranDate(scheduledAt, locale),
            }),
      );
      onCreated();
      onClose();
    } catch (error) {
      toast.error(
        (error as { message?: string })?.message ??
          t('compose.errors.saveFailed'),
      );
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="lg:max-w-3xl">
      <div className="flex max-h-[calc(100vh-2rem)] flex-col lg:max-h-[calc(100vh-8rem)]">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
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
            onClick={onClose}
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
                accept={ACCEPTED.join(',')}
                className="hidden"
                onChange={(event) => pickFile(event.target.files)}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 transition hover:border-slate-300',
                  previewUrl && 'border-solid border-slate-200 bg-white',
                )}
              >
                {previewUrl ? (
                  // Blob preview of the user's own file; next/image adds nothing here.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt={t('compose.imageAlt')}
                    className="size-full object-cover"
                  />
                ) : (
                  <span className="flex flex-col items-center gap-2 p-6 text-center text-sm text-slate-500">
                    <IconPhoto className="size-8 text-slate-300" />
                    {t('compose.pickImage')}
                    <span className="text-xs text-slate-400">
                      {t('compose.imageHint', { size: MAX_MEGABYTES })}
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
          <div className="rounded-2xl border border-slate-200 p-4">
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

            {!publishNow && (
              <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
                <Calendar
                  selectedDates={[day]}
                  minSelectableDate={startOfDay(tehranNow())}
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
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    {formatTehranDate(day, locale)}
                  </p>
                </div>
              </div>
            )}

            {isPastSlot && <Warning text={t('compose.pastSlot')} />}

            {outlivesToken && <Warning text={t('compose.tokenExpires')} />}
          </div>

          {/*
            Placed after the slot, not beside the caption: the agency writes the
            post first and only then decides what happens under it. Off by
            default — a post that DMs strangers must be an explicit choice.
          */}
          <AutoReplyFields value={autoReply} onChange={setAutoReply} />

          {/* Publishing is one-way on this API — say so before, not after. */}
          <p className="flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-xs leading-6 text-slate-500">
            <IconAlertTriangle className="mt-0.5 size-4 shrink-0 text-slate-400" />
            {t('compose.oneWayNote')}
          </p>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4">
          <Button
            variant="outline"
            onClick={onClose}
            className="border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            {t('cancel')}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isLoading || !file || isPastSlot || !!issue}
            className="gap-2"
          >
            <IconSend className="size-4" />
            {isLoading
              ? t('compose.submitting')
              : publishNow
                ? t('compose.publish')
                : t('compose.schedule')}
          </Button>
        </footer>
      </div>
    </Modal>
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
