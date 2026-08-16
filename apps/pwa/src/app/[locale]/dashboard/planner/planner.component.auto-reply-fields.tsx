'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { useTranslations } from 'next-intl';
import { Input, ToggleSwitch } from '@/ui/atoms';
import { IconAlertTriangle, IconMessage2Share } from '@tabler/icons-react';
import { usePlannerText } from './planner.format';
import {
  AUTO_REPLY_KEYWORD_MAX,
  AUTO_REPLY_MESSAGE_MAX,
  AutoReplyDraft,
} from './planner.types';

/**
 * The rule that turns a comment into a DM: a word to wait for, and the message
 * that answers it.
 *
 * Shared by the compose modal and the post modal because it is literally the
 * same decision at two moments — arming a post before it goes out, and fixing
 * or silencing it after. Two copies of this form would drift, and the half that
 * drifted would be the one editing a post that is already public.
 */
export function AutoReplyFields({
  value,
  onChange,
  /** Set once the post is live: the wording shifts from "will" to "is". */
  isLive = false,
  sentCount = 0,
}: {
  value: AutoReplyDraft;
  onChange: (next: AutoReplyDraft) => void;
  isLive?: boolean;
  sentCount?: number;
}) {
  const t = useTranslations('dashboard.planner.autoReply');
  const { autoReplyIssue } = usePlannerText();
  const problem = autoReplyIssue(value);

  const set = (patch: Partial<AutoReplyDraft>) =>
    onChange({ ...value, ...patch });

  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      {/*
        One row while off. The feature is optional, and its explanation only
        matters to someone who has just turned it on — spending a paragraph on
        it in every compose pushed the parts of the form that are not optional
        further down the phone screen.
      */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <IconMessage2Share className="size-5 text-slate-400" />
          {t('title')}
        </span>

        <ToggleSwitch
          label={value.autoReplyEnabled ? t('on') : t('off')}
          labelClass="text-sm text-slate-600"
          checked={value.autoReplyEnabled}
          onChange={(next) => set({ autoReplyEnabled: next })}
          size="sm"
        />
      </div>

      {value.autoReplyEnabled && (
        <div className="mt-4 space-y-4">
          <p className="text-xs leading-6 text-slate-500">{t('body')}</p>

          <div className="grid gap-4 lg:grid-cols-[14rem_1fr] lg:items-start">
            <Input
              label={t('keywordLabel')}
              value={value.autoReplyKeyword}
              maxLength={AUTO_REPLY_KEYWORD_MAX}
              // What an agency will almost always write, offered not imposed.
              placeholder={t('keywordPlaceholder')}
              onChange={(event) =>
                set({ autoReplyKeyword: event.target.value })
              }
            />

            {/*
              Said plainly because it decides how the agency writes their
              caption: the match is forgiving, so "قیمت؟" and "قیمت" both work
              and they do not need to teach anyone exact spelling.
            */}
            <p className="rounded-xl bg-slate-50 p-3 text-xs leading-6 text-slate-500">
              {t('keywordHint')}
            </p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="auto-reply-message"
                className="text-sm font-medium text-slate-700"
              >
                {t('messageLabel')}
              </label>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  value.autoReplyMessage.length > AUTO_REPLY_MESSAGE_MAX
                    ? 'text-red-600'
                    : 'text-slate-400',
                )}
              >
                {t('messageCounter', {
                  count: value.autoReplyMessage.length,
                  max: AUTO_REPLY_MESSAGE_MAX,
                })}
              </span>
            </div>

            <textarea
              id="auto-reply-message"
              value={value.autoReplyMessage}
              maxLength={AUTO_REPLY_MESSAGE_MAX}
              onChange={(event) =>
                set({ autoReplyMessage: event.target.value })
              }
              rows={6}
              placeholder={t('messagePlaceholder')}
              className="w-full resize-none rounded-2xl border border-slate-200 bg-white p-3 text-sm leading-7 outline-none transition focus:border-slate-400"
            />

            {/*
              Two platform rules that change what the agency should write, so
              they belong next to the box they write in — not in a help page.
              Instagram allows exactly one automatic DM per comment, and every
              automated message must say that it is automated.
            */}
            <p className="mt-2 text-xs leading-6 text-slate-500">
              {t('messageHint')}
            </p>
          </div>

          {isLive && (
            <p className="text-xs leading-6 text-slate-500">
              {t('liveNote')}
              {sentCount > 0 && ` ${t('liveSent', { count: sentCount })}`}
            </p>
          )}

          {problem && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
              {problem}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
