'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { useAuth } from '@/components/auth/auth.context.provider';
import {
  SetupChecklist,
  SetupStep,
} from '@/components/dashboard/dashboard.component.setup-checklist';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCalendarPlus,
  IconMessageDots,
} from '@tabler/icons-react';
import { useMyAgency } from './agency/agency.api';
import { agencyStatusMeta } from './agency/agency.types';
import { useInstagramConnection } from './instagram/instagram.api';
import { InstagramAccount } from './instagram/instagram.types';

/**
 * The agency's front door (E4-1).
 *
 * It answers three questions in a fixed order — who am I here, is my Instagram
 * connected and healthy, what do I do next — because that is the order an
 * agency setting up for the first time needs them in. That ordering is the
 * information architecture, not a layout choice.
 */
export default function DashboardPage() {
  const agencyQuery = useMyAgency();
  const connectionQuery = useInstagramConnection();
  const { user } = useAuth();

  const agency = agencyQuery.data?.agency ?? null;
  const account = connectionQuery.data?.account ?? null;
  const isConnected = connectionQuery.data?.connected ?? false;

  const steps: SetupStep[] = [
    {
      id: 'agency',
      title: 'ثبت مشخصات آژانس',
      description: 'نام و راه ارتباطی آژانس شما؛ همان چیزی که مسافر می‌بیند.',
      done: !!agency,
      href: '/dashboard/agency',
      actionLabel: agency ? 'ویرایش' : 'ثبت آژانس',
    },
    {
      id: 'instagram',
      title: 'اتصال حساب اینستاگرام',
      description:
        'برای انتشار پست و پاسخ‌گویی، حساب بیزنس آژانس را متصل کنید.',
      done: isConnected,
      href: '/dashboard/instagram',
      actionLabel: account ? 'مدیریت اتصال' : 'اتصال',
      detail: account ? <ConnectionDetail account={account} /> : undefined,
    },
  ];

  const isReady = agencyQuery.data !== undefined && connectionQuery.data !== undefined;

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow overflow-auto pb-2">
          <DataView
            data={isReady || undefined}
            error={agencyQuery.error || connectionQuery.error}
            isLoading={agencyQuery.isLoading || connectionQuery.isLoading}
            onRetry={() => {
              agencyQuery.refresh();
              connectionQuery.refresh();
            }}
            errorMessage="بارگذاری پیشخوان انجام نشد."
            className="space-y-6"
          >
            <header className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                    {agency
                      ? agency.name
                      : `خوش آمدید${user?.firstName ? `، ${user.firstName}` : ''}`}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {agency
                      ? 'خلاصهٔ وضعیت حساب آژانس شما'
                      : 'برای شروع، چند گام کوتاه باقی مانده است.'}
                  </p>
                </div>

                {agency && (
                  <span
                    className={cn(
                      'rounded-full px-3 py-1 text-xs font-medium ring-1',
                      agencyStatusMeta[agency.status].tone,
                    )}
                  >
                    {agencyStatusMeta[agency.status].label}
                  </span>
                )}
              </div>

              {/* Why a pending agency isn't listed publicly — stated, not discovered. */}
              {agency && agency.status !== 'active' && (
                <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-500">
                  {agencyStatusMeta[agency.status].hint}
                </p>
              )}
            </header>

            <SetupChecklist steps={steps} />

            <NextUpCard ready={isConnected} />
          </DataView>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

/** The account identity, on the home screen because publishing is unforgiving. */
function ConnectionDetail({ account }: { account: InstagramAccount }) {
  const needsAttention =
    account.status === 'expired' ||
    account.expiringSoon ||
    account.missingScopes.length > 0;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="inline-flex items-center gap-1.5 text-slate-700">
        <IconBrandInstagram className="size-4 text-slate-400" />
        <span dir="ltr" className="font-medium">
          @{account.username}
        </span>
      </span>

      {needsAttention && (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
          <IconAlertTriangle className="size-3.5" />
          {account.status === 'expired'
            ? 'اعتبار اتصال تمام شده'
            : 'نیازمند اتصال مجدد'}
        </span>
      )}
    </div>
  );
}

/**
 * What this door leads to. The planner (E2-M5) and the inbox (E2-M2) are not
 * built yet, and saying so plainly beats a dead link or a fake screen.
 */
function NextUpCard({ ready }: { ready: boolean }) {
  const items = [
    {
      icon: <IconCalendarPlus className="size-5" />,
      title: 'زمان‌بندی و انتشار پست',
      description:
        'تقویم محتوا، نگارش پست (آزاد یا از روی تور) و انتشار خودکار در زمان مقرر.',
    },
    {
      icon: <IconMessageDots className="size-5" />,
      title: 'پاسخ به دایرکت و کامنت',
      description:
        'صندوق یکپارچهٔ پیام‌ها با پیش‌نویس هوشمند، پس از تأیید نهایی متا.',
    },
  ];

  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-slate-900">قدم بعدی</h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
          به‌زودی
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {ready
          ? 'حساب شما آماده است. این ابزارها به‌زودی در همین پنل فعال می‌شوند.'
          : 'پس از تکمیل گام‌های بالا، این ابزارها در دسترس شما خواهد بود.'}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-slate-100 p-4"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-slate-50 text-slate-400">
              {item.icon}
            </span>
            <p className="mt-3 font-semibold text-slate-800">{item.title}</p>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              {item.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
