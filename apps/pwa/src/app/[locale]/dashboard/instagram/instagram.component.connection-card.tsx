'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCircleCheckFilled,
  IconClockExclamation,
  IconPlugConnected,
  IconPlugConnectedX,
  IconShieldLock,
} from '@tabler/icons-react';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useDisconnectInstagram, useInstagramAuthorizeUrl } from './instagram.api';
import { InstagramAccount } from './instagram.types';

/** Persian digits everywhere numbers are read aloud — matches the tour listing. */
const fa = (value: number) => value.toLocaleString('fa-IR');

/**
 * What the agency actually gets, in their words rather than Meta's scope names.
 * Shown *before* connecting: the authorize screen asks for five permissions and
 * an agency handing over its most valuable asset deserves to know why.
 */
const CAPABILITIES = [
  'انتشار و زمان‌بندی پست از پنل',
  'پاسخ به دایرکت و کامنت (پس از تأیید متا)',
  'گزارش عملکرد پست‌ها',
];

export function InstagramConnectionCard({
  account,
  hasAgency,
  onChanged,
}: {
  account: InstagramAccount | null;
  hasAgency: boolean;
  onChanged: () => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { submit: requestUrl, isLoading: isRedirecting } =
    useInstagramAuthorizeUrl();
  const { submit: disconnect, isLoading: isDisconnecting } =
    useDisconnectInstagram();

  const startConnect = async () => {
    try {
      const { url } = await requestUrl({});
      // Full navigation, not a fetch: the agency has to authorize on Meta.
      window.location.href = url;
    } catch (error) {
      toast.error(
        (error as { message?: string })?.message ??
          'شروع فرایند اتصال ممکن نشد. دوباره تلاش کنید.',
      );
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnect();
      setConfirmOpen(false);
      onChanged();
      toast.success('اتصال اینستاگرام قطع شد.');
    } catch (error) {
      toast.error(
        (error as { message?: string })?.message ?? 'قطع اتصال انجام نشد.',
      );
    }
  };

  if (!hasAgency) {
    return <AgencyFirstNotice />;
  }

  if (!account || account.status === 'revoked') {
    return (
      <DisconnectedCard onConnect={startConnect} isLoading={isRedirecting} />
    );
  }

  const isExpired = account.status === 'expired';
  const needsReconnect =
    isExpired || account.expiringSoon || account.missingScopes.length > 0;

  return (
    <>
      <section className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'flex size-12 items-center justify-center rounded-2xl',
                isExpired
                  ? 'bg-slate-100 text-slate-400'
                  : 'bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white',
              )}
            >
              <IconBrandInstagram className="size-7" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900" dir="ltr">
                  @{account.username}
                </span>
                <StatusPill account={account} />
              </div>
              <p className="mt-0.5 text-sm text-slate-500">
                {account.accountType
                  ? `حساب ${account.accountType.toLowerCase() === 'business' ? 'بیزنس' : account.accountType}`
                  : 'حساب متصل'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {needsReconnect && (
              <Button
                size="sm"
                onClick={startConnect}
                disabled={isRedirecting}
                className="gap-1.5"
              >
                <IconPlugConnected className="size-4" />
                {isRedirecting ? 'در حال انتقال...' : 'اتصال مجدد'}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmOpen(true)}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <IconPlugConnectedX className="size-4" />
              قطع اتصال
            </Button>
          </div>
        </div>

        {/*
          The health line. A long-lived token dies after ~۶۰ روز, and a token
          that dies unnoticed is a scheduled post that silently fails — so
          expiry is stated plainly instead of being discovered later.
        */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          {isExpired ? (
            <Notice
              tone="danger"
              icon={<IconAlertTriangle className="size-5 shrink-0" />}
              title="اعتبار اتصال تمام شده است"
              body="تا زمانی که دوباره متصل نشوید، امکان انتشار پست وجود ندارد."
            />
          ) : account.expiringSoon ? (
            <Notice
              tone="warning"
              icon={<IconClockExclamation className="size-5 shrink-0" />}
              title={`اعتبار اتصال ${expiryPhrase(account.expiresInDays)} تمام می‌شود`}
              body="برای جلوگیری از توقف انتشار پست‌ها، همین حالا اتصال را تازه کنید."
            />
          ) : (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <IconCircleCheckFilled className="size-4 text-emerald-500" />
                اتصال سالم است
              </span>
              {account.expiresInDays !== null && (
                <span>اعتبار تا {fa(account.expiresInDays)} روز دیگر</span>
              )}
              <span>{fa(account.scopes.length)} دسترسی فعال</span>
            </div>
          )}

          {account.missingScopes.length > 0 && !isExpired && (
            <Notice
              className="mt-3"
              tone="warning"
              icon={<IconAlertTriangle className="size-5 shrink-0" />}
              title="این اتصال همهٔ دسترسی‌های لازم را ندارد"
              body="اتصال مجدد، دسترسی‌های جدید را هم فعال می‌کند."
            />
          )}
        </div>
      </section>

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDisconnect}
        title="قطع اتصال اینستاگرام"
        message={
          isDisconnecting
            ? 'در حال قطع اتصال...'
            : `با قطع اتصال، انتشار و زمان‌بندی پست برای @${account.username} متوقف می‌شود. پست‌های منتشرشده در اینستاگرام باقی می‌مانند.`
        }
        confirmButtonText="قطع اتصال"
      />
    </>
  );
}

function DisconnectedCard({
  onConnect,
  isLoading,
}: {
  onConnect: () => void;
  isLoading: boolean;
}) {
  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6 shadow-sm">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white">
          <IconBrandInstagram className="size-7" />
        </span>
        <div className="grow">
          <h2 className="font-bold text-slate-900">
            حساب اینستاگرام آژانس را متصل کنید
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            برای انتشار پست و پاسخ‌گویی از پنل، به یک حساب بیزنس اینستاگرام نیاز
            دارید. اتصال از طریق ورود رسمی اینستاگرام انجام می‌شود.
          </p>

          <ul className="mt-4 space-y-2">
            {CAPABILITIES.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 text-sm text-slate-600"
              >
                <IconCircleCheckFilled className="size-4 shrink-0 text-emerald-500" />
                {item}
              </li>
            ))}
          </ul>

          <Button
            onClick={onConnect}
            disabled={isLoading}
            className="mt-5 gap-2"
          >
            <IconBrandInstagram className="size-5" />
            {isLoading ? 'در حال انتقال به اینستاگرام...' : 'اتصال حساب اینستاگرام'}
          </Button>

          {/* Account safety is the first objection every agency raises. */}
          <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500">
            <IconShieldLock className="mt-0.5 size-4 shrink-0" />
            رمز عبور شما را دریافت نمی‌کنیم و تنها از API رسمی متا استفاده
            می‌شود. هر زمان بخواهید می‌توانید اتصال را قطع کنید.
          </p>
        </div>
      </div>
    </section>
  );
}

function AgencyFirstNotice() {
  return (
    <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <IconBrandInstagram className="size-7" />
      </span>
      <h2 className="mt-4 font-bold text-slate-900">
        ابتدا مشخصات آژانس را ثبت کنید
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-600">
        حساب اینستاگرام به آژانس شما متصل می‌شود، پس اول باید بدانیم آژانس شما
        کیست.
      </p>
      <Link href="/dashboard/agency" className="mt-4 inline-block">
        <Button size="sm">ثبت مشخصات آژانس</Button>
      </Link>
    </section>
  );
}

function StatusPill({ account }: { account: InstagramAccount }) {
  const tone =
    account.status === 'expired'
      ? 'bg-red-50 text-red-600 ring-red-100'
      : account.expiringSoon
        ? 'bg-amber-50 text-amber-700 ring-amber-100'
        : 'bg-emerald-50 text-emerald-600 ring-emerald-100';

  const label =
    account.status === 'expired'
      ? 'نیازمند اتصال مجدد'
      : account.expiringSoon
        ? 'رو به انقضا'
        : 'متصل';

  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
        tone,
      )}
    >
      {label}
    </span>
  );
}

function Notice({
  tone,
  icon,
  title,
  body,
  className,
}: {
  tone: 'warning' | 'danger';
  icon: React.ReactNode;
  title: string;
  body: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-2xl p-3.5',
        tone === 'danger'
          ? 'bg-red-50 text-red-700'
          : 'bg-amber-50 text-amber-800',
        className,
      )}
    >
      {icon}
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-xs leading-5 opacity-90">{body}</p>
      </div>
    </div>
  );
}

/** "امروز" reads better than "۰ روز دیگر" on the last day of a token's life. */
function expiryPhrase(days: number | null): string {
  if (days === null) return 'به‌زودی';
  if (days <= 0) return 'امروز';
  return `${fa(days)} روز دیگر`;
}
