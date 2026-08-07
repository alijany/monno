'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { useAuth } from '@/components/auth/auth.context.provider';
import {
  SetupChecklist,
  SetupStep,
} from '@/components/dashboard/dashboard.component.setup-checklist';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCalendarPlus,
  IconMessageDots,
  IconWorldWww,
} from '@tabler/icons-react';
import Link from 'next/link';
import { useMyAgency } from './agency/agency.api';
import { agencyStatusMeta, AgencyWebsite } from './agency/agency.types';
import { useInstagramConnection } from './instagram/instagram.api';
import { InstagramAccount } from './instagram/instagram.types';
import { websiteState, websiteStateMeta } from './website/website.types';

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

            {/*
              Not a checklist step: a website is optional and stays optional, so
              a step for it could never be ticked by an agency without one — and
              a permanently unfinishable checklist reads as a broken promise
              (docs/engine/e4-agency-shell.md §2.7). It sits beside the checklist
              because it answers a different question: how tours get listed.
            */}
            {agency && <WebsiteStatusCard website={agency.website} />}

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
 * How the agency's tours reach the public listing (E4-8). Deliberately states
 * where things stand rather than promising a listing: submitting a site puts it
 * in a review queue, and a recipe still has to be written before a single tour
 * appears.
 */
function WebsiteStatusCard({ website }: { website?: AgencyWebsite }) {
  const state = websiteState(website);
  const meta = state === 'none' ? null : websiteStateMeta[state];

  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              state === 'linked'
                ? 'bg-emerald-50 text-emerald-500'
                : 'bg-slate-50 text-slate-400',
            )}
          >
            <IconWorldWww className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-bold text-slate-900">وب‌سایت آژانس</h2>
              {meta && (
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                    meta.tone,
                  )}
                >
                  {meta.label}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {website ? (
                <span dir="ltr" className="font-medium text-slate-700">
                  {website.url.replace(/^https?:\/\//, '')}
                </span>
              ) : (
                'اگر تورهای شما روی وب‌سایتتان منتشر می‌شود، آن را معرفی کنید تا تورها را از همان‌جا بخوانیم.'
              )}
            </p>
          </div>
        </div>

        <Link href="/dashboard/website" className="shrink-0">
          <Button
            size="sm"
            variant={website ? 'outline' : 'primary'}
            className={cn(
              website && 'border-slate-200 text-slate-600 hover:bg-slate-50',
            )}
          >
            {website ? 'مدیریت' : 'معرفی وب‌سایت'}
          </Button>
        </Link>
      </div>
    </section>
  );
}

/**
 * What this door leads to. The planner is live since E2-M5; the inbox (E2-M2)
 * is still blocked on Meta publishing the app, and saying so plainly beats a
 * dead link or a fake screen.
 */
function NextUpCard({ ready }: { ready: boolean }) {
  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
      <h2 className="font-bold text-slate-900">قدم بعدی</h2>
      <p className="mt-1 text-sm text-slate-600">
        {ready
          ? 'حساب شما آماده است — می‌توانید اولین پست خود را زمان‌بندی کنید.'
          : 'پس از تکمیل گام‌های بالا، این ابزارها در دسترس شما خواهد بود.'}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-100 p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-slate-50 text-slate-400">
            <IconCalendarPlus className="size-5" />
          </span>
          <p className="mt-3 font-semibold text-slate-800">
            زمان‌بندی و انتشار پست
          </p>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            تقویم محتوا، نگارش پست و انتشار خودکار در زمان مقرر.
          </p>
          <Link href="/dashboard/planner" className="mt-3 inline-block">
            <Button size="sm" variant={ready ? 'primary' : 'outline'}>
              {ready ? 'ساختن اولین پست' : 'دیدن تقویم'}
            </Button>
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-100 p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="flex size-10 items-center justify-center rounded-xl bg-slate-50 text-slate-400">
              <IconMessageDots className="size-5" />
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
              به‌زودی
            </span>
          </div>
          <p className="mt-3 font-semibold text-slate-800">
            پاسخ به دایرکت و کامنت
          </p>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            صندوق یکپارچهٔ پیام‌ها با پیش‌نویس هوشمند، پس از تأیید نهایی متا.
          </p>
        </div>
      </div>
    </section>
  );
}
