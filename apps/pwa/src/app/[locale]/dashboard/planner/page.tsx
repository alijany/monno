'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCalendarPlus,
  IconPlus,
} from '@tabler/icons-react';
import { calendarFns } from '@/i18n/i18n.util.calendar';
import { useLocale } from 'next-intl';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { plannerKey, usePlannerBoard } from './planner.api';
import { PlannerCalendar } from './planner.component.calendar';
import { ComposeModal } from './planner.component.compose-modal';
import { PostModal } from './planner.component.post-modal';
import {
  localeNum,
  formatTehranDate,
  monthGrid,
  ScheduledPost,
  tehranNow,
} from './planner.types';

/**
 * The post planner (E2-M5 / E2-9).
 *
 * A month calendar of what is going out and when, and a compose flow that ends
 * with the post publishing itself at its slot. Instagram's API has no native
 * scheduling — this screen and the dispatcher behind it *are* the product gap
 * being filled (`docs/engine/e2-engagement-agent.md` §8).
 */
export default function PlannerPage() {
  const locale = useLocale();
  const [viewMonth, setViewMonth] = useState<Date>(() => tehranNow());
  const [composeDay, setComposeDay] = useState<Date | null>(null);
  const [isComposing, setIsComposing] = useState(false);
  const [openPost, setOpenPost] = useState<ScheduledPost | null>(null);

  /**
   * The window covers the whole 42-cell grid, not the calendar month, so a post
   * shown in a leading or trailing cell is actually loaded rather than
   * mysteriously missing from a day that is visibly on screen.
   */
  const [from, to] = useMemo(() => {
    const { startOfDay, endOfDay } = calendarFns(locale);
    const days = monthGrid(viewMonth, locale);
    return [startOfDay(days[0]), endOfDay(days[days.length - 1])];
  }, [viewMonth, locale]);

  const boardKey = plannerKey(from, to);
  const { data, error, isLoading, refresh } = usePlannerBoard(from, to);

  const account = data?.account;
  const posts = useMemo(() => data?.posts ?? [], [data]);
  const failedPosts = useMemo(
    () => posts.filter((post) => post.status === 'failed'),
    [posts],
  );

  const startCompose = (day: Date | null) => {
    setComposeDay(day);
    setIsComposing(true);
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow space-y-6 overflow-auto">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                تقویم انتشار
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                پست‌ها را از قبل بنویسید و زمان انتشارشان را مشخص کنید؛ در همان
                ساعت روی اینستاگرام آژانس منتشر می‌شوند.
              </p>
            </div>

            {data && account?.connected && (
              <div className="flex items-center gap-3">
                <QuotaChip used={data.quota.used} cap={data.quota.cap} />
                <Button onClick={() => startCompose(null)} className="gap-1.5">
                  <IconPlus className="size-4" />
                  پست جدید
                </Button>
              </div>
            )}
          </header>

          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            onRetry={refresh}
            errorMessage="تقویم انتشار بارگذاری نشد."
            className="space-y-4"
          >
            {account && !account.connected ? (
              <ConnectFirstNotice />
            ) : (
              <>
                {failedPosts.length > 0 && (
                  <FailedBanner
                    posts={failedPosts}
                    onOpen={(post) => setOpenPost(post)}
                  />
                )}

                <PlannerCalendar
                  posts={posts}
                  viewMonth={viewMonth}
                  onChangeMonth={setViewMonth}
                  onPickDay={(day) => startCompose(day)}
                  onOpenPost={setOpenPost}
                  canCompose={!!account?.connected}
                />

                {posts.length === 0 && (
                  <p className="text-center text-sm text-slate-500">
                    برای این ماه پستی برنامه‌ریزی نشده است. روی یک روز کلیک کنید
                    تا اولین پست را بسازید.
                  </p>
                )}
              </>
            )}
          </DataView>
        </div>

        {account?.connected && (
          <ComposeModal
            isOpen={isComposing}
            onClose={() => setIsComposing(false)}
            boardKey={boardKey}
            initialDay={composeDay}
            account={account}
            onCreated={refresh}
          />
        )}

        <PostModal
          post={openPost}
          boardKey={boardKey}
          onClose={() => setOpenPost(null)}
          onChanged={refresh}
        />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

/**
 * Instagram accepts 100 API-published posts per account per 24h. Shown only as
 * it gets close to mattering — a counter reading "۲ از ۱۰۰" every day is noise,
 * but discovering the cap at the moment a post fails is worse.
 */
function QuotaChip({ used, cap }: { used: number; cap: number }) {
  const locale = useLocale();
  if (used < cap * 0.8) return null;

  return (
    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-100">
      {localeNum(used, locale)} از {localeNum(cap, locale)} پست امروز
    </span>
  );
}

function FailedBanner({
  posts,
  onOpen,
}: {
  posts: ScheduledPost[];
  onOpen: (post: ScheduledPost) => void;
}) {
  const locale = useLocale();
  return (
    <section className="rounded-2xl bg-red-50 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-red-800">
        <IconAlertTriangle className="size-4" />
        {localeNum(posts.length, locale)} پست منتشر نشد
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {posts.map((post) => (
          <button
            key={post.id}
            type="button"
            onClick={() => onOpen(post)}
            className="rounded-full bg-white/70 px-3 py-1 text-xs text-red-800 transition hover:bg-white"
          >
            {formatTehranDate(post.scheduledAt, locale)} — دیدن دلیل
          </button>
        ))}
      </div>
    </section>
  );
}

function ConnectFirstNotice() {
  return (
    <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white">
        <IconCalendarPlus className="size-7" />
      </span>
      <h2 className="mt-4 font-bold text-slate-900">
        برای زمان‌بندی پست، حساب اینستاگرام را متصل کنید
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-600">
        انتشار خودکار از طریق API رسمی اینستاگرام انجام می‌شود، پس ابتدا باید
        حساب بیزنس آژانس به پنل متصل باشد.
      </p>
      <Link href="/dashboard/agency/instagram" className="mt-5 inline-block">
        <Button className="gap-2">
          <IconBrandInstagram className="size-5" />
          اتصال حساب اینستاگرام
        </Button>
      </Link>
    </section>
  );
}
