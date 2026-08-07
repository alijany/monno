'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { useLocale } from 'next-intl';
import { Input, ToggleSwitch } from '@/ui/atoms';
import { IconAlertTriangle, IconMessage2Share } from '@tabler/icons-react';
import {
  AUTO_REPLY_KEYWORD_MAX,
  AUTO_REPLY_MESSAGE_MAX,
  AutoReplyDraft,
  autoReplyProblem,
  localeNum,
} from './planner.types';

/** What an agency will almost always want to write, offered rather than imposed. */
const KEYWORD_PLACEHOLDER = 'اطلاعات';

const MESSAGE_PLACEHOLDER =
  'سلام! ممنون که پیام دادید 🌿\nجزئیات این تور، تاریخ‌های حرکت و شرایط رزرو را همین‌جا برایتان می‌فرستم...';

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
  const locale = useLocale();
  const problem = autoReplyProblem(value);

  const set = (patch: Partial<AutoReplyDraft>) =>
    onChange({ ...value, ...patch });

  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <IconMessage2Share className="size-5 text-slate-400" />
            پاسخ خودکار به کامنت‌ها
          </span>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            هر کسی زیر این پست کلیدواژه را کامنت کند، پیام شما برایش دایرکت
            می‌شود.
          </p>
        </div>

        <ToggleSwitch
          label={value.autoReplyEnabled ? 'روشن' : 'خاموش'}
          labelClass="text-sm text-slate-600"
          checked={value.autoReplyEnabled}
          onChange={(next) => set({ autoReplyEnabled: next })}
          size="sm"
        />
      </div>

      {value.autoReplyEnabled && (
        <div className="mt-4 space-y-4">
          <div className="grid gap-4 lg:grid-cols-[14rem_1fr] lg:items-start">
            <Input
              label="کلیدواژه"
              value={value.autoReplyKeyword}
              maxLength={AUTO_REPLY_KEYWORD_MAX}
              placeholder={KEYWORD_PLACEHOLDER}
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
              کافی است کلیدواژه جایی در متن کامنت باشد؛ کوچک و بزرگ بودن حروف و
              نیم‌فاصله اهمیتی ندارد. این کلیدواژه را در متن پست هم بنویسید تا
              مخاطب بداند چه کامنتی بگذارد.
            </p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="auto-reply-message"
                className="text-sm font-medium text-slate-700"
              >
                پیامی که فرستاده می‌شود
              </label>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  value.autoReplyMessage.length > AUTO_REPLY_MESSAGE_MAX
                    ? 'text-red-600'
                    : 'text-slate-400',
                )}
              >
                {localeNum(value.autoReplyMessage.length, locale)} /{' '}
                {localeNum(AUTO_REPLY_MESSAGE_MAX, locale)}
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
              placeholder={MESSAGE_PLACEHOLDER}
              className="w-full resize-none rounded-2xl border border-slate-200 bg-white p-3 text-sm leading-7 outline-none transition focus:border-slate-400"
            />

            {/*
              Two platform rules that change what the agency should write, so
              they belong next to the box they write in — not in a help page.
              Instagram allows exactly one automatic DM per comment, and every
              automated message must say that it is automated.
            */}
            <p className="mt-2 text-xs leading-6 text-slate-500">
              اینستاگرام برای هر کامنت فقط یک دایرکت خودکار اجازه می‌دهد، پس هر
              چه لازم است در همین یک پیام بنویسید. یک خط کوتاه هم به انتهای پیام
              اضافه می‌شود که می‌گوید پاسخ خودکار است — این را اینستاگرام لازم
              دارد.
            </p>
          </div>

          {isLive && (
            <p className="text-xs leading-6 text-slate-500">
              این پست منتشر شده است؛ تغییر این بخش روی کامنت‌های تازه اثر
              می‌گذارد و کسانی که تا الان پاسخ گرفته‌اند دوباره پیام نمی‌گیرند.
              {sentCount > 0 && ` تا این لحظه ${localeNum(sentCount, locale)} نفر پاسخ گرفته‌اند.`}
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
