'use client';

import { Link } from '@/i18n/i18n.navigation';
import { formatAmount } from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, ToggleSwitch } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconAlertTriangle,
  IconClockPlay,
  IconInfoCircle,
  IconPencil,
  IconPlaneDeparture,
  IconRefresh,
  IconTrash,
  IconWorldWww,
} from '@tabler/icons-react';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { AgencyWebsite } from '../agency/agency.types';
import { useRemoveWebsite, useSetWebsite } from './website.api';
import {
  INVALID_URL_HINT,
  looksLikeUrl,
  websiteState,
  websiteStateMeta,
} from './website.types';

/** Reads back an address without the scheme — how an agency says it out loud. */
const displayUrl = (url: string) => url.replace(/^https?:\/\//, '');

export function WebsiteCard({
  website,
  hasAgency,
  onChanged,
}: {
  website?: AgencyWebsite;
  hasAgency: boolean;
  onChanged: () => void;
}) {
  const [isEditing, setEditing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { submit: save, isLoading: isSaving } = useSetWebsite();
  const { submit: remove, isLoading: isRemoving } = useRemoveWebsite();

  if (!hasAgency) return <AgencyFirstNotice />;

  const persist = async (url: string, crawlConsent: boolean) => {
    await save({ url, crawlConsent });
    onChanged();
  };

  if (!website || isEditing) {
    return (
      <WebsiteForm
        website={website}
        isSaving={isSaving}
        onCancel={website ? () => setEditing(false) : undefined}
        onSubmit={async (url, crawlConsent) => {
          await persist(url, crawlConsent);
          setEditing(false);
          toast.success(
            website ? 'آدرس وب‌سایت به‌روزرسانی شد' : 'وب‌سایت شما ثبت شد',
          );
        }}
      />
    );
  }

  const state = websiteState(website);
  const meta = websiteStateMeta[state];

  const handleConsent = async (next: boolean) => {
    try {
      await persist(website.url, next);
      toast.success(
        next
          ? 'اجازهٔ خواندن تورها ثبت شد'
          : 'خواندن تورها از وب‌سایت متوقف شد',
      );
    } catch (error) {
      toast.error(
        (error as { message?: string })?.message ?? 'تغییر وضعیت انجام نشد',
      );
    }
  };

  const handleRemove = async () => {
    try {
      await remove();
      setConfirmOpen(false);
      onChanged();
      toast.success('وب‌سایت حذف شد');
    } catch (error) {
      setConfirmOpen(false);
      toast.error((error as { message?: string })?.message ?? 'حذف انجام نشد');
    }
  };

  return (
    <>
      <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-2xl',
                state === 'linked'
                  ? 'bg-emerald-50 text-emerald-500'
                  : 'bg-slate-100 text-slate-400',
              )}
            >
              <IconWorldWww className="size-7" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={website.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  dir="ltr"
                  className="truncate font-bold text-slate-900 hover:underline"
                >
                  {displayUrl(website.url)}
                </a>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                    meta.tone,
                  )}
                >
                  {meta.label}
                </span>
              </div>
              {website.consentAt && (
                <p className="mt-0.5 text-sm text-slate-500">
                  ثبت اجازه: {formatDate(website.consentAt)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing(true)}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <IconPencil className="size-4" />
              ویرایش آدرس
            </Button>
            {/* Removal is refused server-side once a crawl is linked — don't offer it. */}
            {!website.linked && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirmOpen(true)}
                className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <IconTrash className="size-4" />
                حذف
              </Button>
            )}
          </div>
        </div>

        <p className="mt-5 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-600">
          {meta.body}
        </p>

        {website.linked && <CrawlState website={website} />}

        {/* The consent switch is the agency's stop button, so it stays one tap away. */}
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3.5">
          <div className="min-w-0 grow">
            <p className="text-sm font-semibold text-slate-800">
              اجازهٔ خواندن تورها از این وب‌سایت
            </p>
            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              بدون این اجازه، هیچ اطلاعاتی از سایت شما خوانده نمی‌شود. هر زمان
              می‌توانید آن را خاموش کنید.
            </p>
          </div>
          <ToggleSwitch
            checked={website.crawlConsent}
            onChange={handleConsent}
            disabled={isSaving}
            onColor="bg-emerald-500"
            aria-label="اجازهٔ خواندن تورها از وب‌سایت"
          />
        </div>
      </section>

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleRemove}
        title="حذف وب‌سایت"
        message={
          isRemoving
            ? 'در حال حذف...'
            : `آدرس ${displayUrl(website.url)} و اجازهٔ خواندن آن حذف می‌شود. هر زمان بخواهید می‌توانید دوباره ثبتش کنید.`
        }
        confirmButtonText="حذف وب‌سایت"
      />
    </>
  );
}

/**
 * What being connected has actually produced. Split from the status line
 * because "wired up" and "has read your tours" are different facts, and a card
 * that reports the first as if it were the second is the kind of thing an
 * agency discovers as a bug days later.
 */
function CrawlState({ website }: { website: AgencyWebsite }) {
  if (!website.lastCrawledAt) {
    return (
      <div className="mt-3 flex items-start gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <IconClockPlay className="mt-0.5 size-4 shrink-0 text-slate-400" />
        <span className="leading-6">
          هنوز خوانشی از سایت شما انجام نشده است. اولین خوانش به‌زودی انجام
          می‌شود و نتیجه‌اش همین‌جا نمایش داده خواهد شد.
        </span>
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-emerald-50/60 px-4 py-3 text-sm text-slate-600">
      <span className="inline-flex items-center gap-1.5">
        <IconRefresh className="size-4 text-emerald-500" />
        آخرین خوانش: {formatDate(website.lastCrawledAt)}
      </span>
      {/* The count is the agency's cue to go look — leaving it as a bare number
          was the whole gap E4-4 closed. */}
      <Link
        href="/dashboard/my-tours"
        className="inline-flex items-center gap-1.5 hover:text-slate-800"
      >
        <IconPlaneDeparture className="size-4 text-emerald-500" />
        <span className="underline decoration-emerald-200 underline-offset-4">
          {formatAmount(website.tourCount)} تور از این سایت ثبت شده
        </span>
      </Link>
    </div>
  );
}

/**
 * The add/edit form. Doubles as the empty state, because "introduce your
 * website" is a one-field job and a card that only announces emptiness before
 * revealing the same field wastes the agency's first visit.
 */
function WebsiteForm({
  website,
  isSaving,
  onSubmit,
  onCancel,
}: {
  website?: AgencyWebsite;
  isSaving: boolean;
  onSubmit: (url: string, crawlConsent: boolean) => Promise<void>;
  onCancel?: () => void;
}) {
  const [url, setUrl] = useState(website ? displayUrl(website.url) : '');
  const [consent, setConsent] = useState(website?.crawlConsent ?? true);
  const [error, setError] = useState<string | undefined>();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!url.trim()) {
      setError('آدرس وب‌سایت را وارد کنید');
      return;
    }
    if (!looksLikeUrl(url)) {
      setError(INVALID_URL_HINT);
      return;
    }

    setError(undefined);
    try {
      await onSubmit(url.trim(), consent);
    } catch (submitError) {
      // The server owns URL validity; surface its wording rather than guessing.
      setError(
        (submitError as { message?: string })?.message ??
          'ثبت وب‌سایت انجام نشد',
      );
    }
  };

  return (
    <form
      onSubmit={submit}
      className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6"
    >
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <IconWorldWww className="size-7" />
        </span>
        <div className="grow">
          <h2 className="font-bold text-slate-900">
            {website ? 'ویرایش آدرس وب‌سایت' : 'وب‌سایت آژانس خود را معرفی کنید'}
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            اگر تورهای شما روی وب‌سایتتان منتشر می‌شود، می‌توانیم آن‌ها را از
            همان‌جا بخوانیم تا لازم نباشد دوباره واردشان کنید.
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <Input
          label="آدرس وب‌سایت"
          placeholder="example.com"
          dir="ltr"
          className="text-left"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          error={error}
          disabled={isSaving}
        />

        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3.5">
          <div className="min-w-0 grow">
            <p className="text-sm font-semibold text-slate-800">
              اجازه می‌دهم تورهای این سایت خوانده شود
            </p>
            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              بدون این اجازه آدرس ثبت می‌شود، اما چیزی از سایت شما خوانده
              نمی‌شود.
            </p>
          </div>
          <ToggleSwitch
            checked={consent}
            onChange={setConsent}
            disabled={isSaving}
            onColor="bg-emerald-500"
            aria-label="اجازهٔ خواندن تورها از وب‌سایت"
          />
        </div>

        {website?.crawlConsent && (
          <p className="flex items-start gap-2 text-xs leading-5 text-amber-700">
            <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
            با تغییر آدرس، اجازهٔ خواندن برای آدرس جدید دوباره ثبت می‌شود.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={isSaving} className="gap-1.5">
            {isSaving ? 'در حال ذخیره...' : website ? 'ذخیره' : 'ثبت وب‌سایت'}
          </Button>
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSaving}
              className="border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              انصراف
            </Button>
          )}
        </div>

        {/* No website is a normal answer, not a failure — say so where it's asked. */}
        {!website && (
          <p className="flex items-start gap-2 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
            <IconInfoCircle className="mt-0.5 size-4 shrink-0" />
            اگر وب‌سایت ندارید، مشکلی نیست. بقیهٔ پنل — از جمله انتشار پست و
            پاسخ‌گویی در اینستاگرام — بدون وب‌سایت هم کار می‌کند و تورهای شما را
            می‌توان دستی ثبت کرد.
          </p>
        )}
      </div>
    </form>
  );
}

function AgencyFirstNotice() {
  return (
    <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <IconWorldWww className="size-7" />
      </span>
      <h2 className="mt-4 font-bold text-slate-900">
        ابتدا مشخصات آژانس را ثبت کنید
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-600">
        وب‌سایت به آژانس شما ثبت می‌شود، پس اول باید بدانیم آژانس شما کیست.
      </p>
      <Link href="/dashboard/agency" className="mt-4 inline-block">
        <Button size="sm">ثبت مشخصات آژانس</Button>
      </Link>
    </section>
  );
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
