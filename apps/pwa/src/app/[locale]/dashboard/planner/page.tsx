'use client';

import { InstagramAvailability } from '@/components/product-capabilities/product-capabilities.component.instagram';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCalendarPlus,
  IconPlus,
} from '@tabler/icons-react';
import { calendarFns } from '@/i18n/i18n.util.calendar';
import { Link, usePathname, useRouter } from '@/i18n/i18n.navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import {
  Suspense,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { plannerKey, usePlannerBoard } from './planner.api';
import { PlannerCalendar } from './planner.component.calendar';
import { PlannerMonthBar } from './planner.component.month-bar';
import { PlannerPostList } from './planner.component.post-list';
import { ComposeModal } from './planner.component.compose-modal';
import { PostModal } from './planner.component.post-modal';
import {
  dayKey,
  formatSlotDate,
  monthGrid,
  PlannerStatusFilter,
  plannerStatusFilters,
  PlannerView,
  ScheduledPost,
  zonedNow,
} from './planner.types';
import { useViewerTimeZone } from '@/i18n/i18n.hook.viewer-time-zone';

/**
 * The post planner (E2-M5 / E2-9).
 *
 * A month calendar of what is going out and when, a list of the same month for
 * everything a cell has no room for, and a compose flow that ends with the post
 * publishing itself at its slot. Instagram's API has no native scheduling —
 * this screen and the dispatcher behind it *are* the product gap being filled
 * (`docs/engine/e2-engagement-agent.md` §8).
 */
export default function PlannerPage() {
  // `useSearchParams` needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <InstagramAvailability><PlannerScreen /></InstagramAvailability>
    </Suspense>
  );
}

function PlannerScreen() {
  const t = useTranslations('dashboard.planner');
  const locale = useLocale();
  const tz = useViewerTimeZone();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [viewMonth, setViewMonth] = useState<Date>(() => zonedNow(tz));
  const [composeDay, setComposeDay] = useState<Date | null>(null);
  const [isComposing, setIsComposing] = useState(false);
  const [openPost, setOpenPost] = useState<ScheduledPost | null>(null);

  /**
   * View, status scope and day scope live in the URL and nowhere else, so a
   * refresh, a back button or a pasted link all land on the same planner. The
   * month deliberately does not: it is where the reader is standing, not what
   * they asked for.
   */
  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) next.delete(key);
        else next.set(key, value);
      }

      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );

  const viewParam = searchParams.get('view');
  const isCompact = useCompactViewport();
  /**
   * Without an explicit choice the screen picks the view the width can carry —
   * a 50px day cell is not where a phone reads captions. An answer in the URL
   * always wins, at every width.
   */
  const view: PlannerView =
    viewParam === 'list' || viewParam === 'calendar'
      ? viewParam
      : isCompact
        ? 'list'
        : 'calendar';

  const statusParam = searchParams.get('status');
  const status = plannerStatusFilters.includes(
    statusParam as PlannerStatusFilter,
  )
    ? (statusParam as PlannerStatusFilter)
    : null;
  const dayScope = searchParams.get('day');

  /**
   * The window covers the whole 42-cell grid, not the calendar month, so a post
   * shown in a leading or trailing cell is actually loaded rather than
   * mysteriously missing from a day that is visibly on screen.
   */
  const [from, to] = useMemo(() => {
    const { startOfDay, endOfDay } = calendarFns(locale);
    const days = monthGrid(viewMonth, locale, tz);
    return [startOfDay(days[0]), endOfDay(days[days.length - 1])];
  }, [viewMonth, locale, tz]);

  const boardKey = plannerKey(from, to);
  const { data, error, isLoading, isValidating, refresh } = usePlannerBoard(
    from,
    to,
  );

  const account = data?.account;
  const posts = useMemo(() => data?.posts ?? [], [data]);
  /**
   * Scoped to the window on screen, not to whatever the cache still holds.
   * While a month is loading the previous month's posts are still rendered
   * (dimmed), and a banner counting *those* failures would name dates the
   * reader has just navigated away from.
   */
  const failedPosts = useMemo(
    () =>
      posts.filter((post) => {
        if (post.status !== 'failed') return false;
        const at = new Date(post.scheduledAt).getTime();
        return at >= from.getTime() && at <= to.getTime();
      }),
    [posts, from, to],
  );

  const startCompose = (picked: Date | null) => {
    setComposeDay(picked);
    setIsComposing(true);
  };

  /** A day scope belongs to the month it came from, so it leaves with it. */
  const changeMonth = (next: Date) => {
    setViewMonth(next);
    if (dayScope) setParams({ day: null });
  };

  const changeView = (next: PlannerView) => {
    setParams({ view: next, ...(next === 'calendar' ? { day: null } : {}) });
  };

  /** The calendar's overflow count hands its day to the only uncapped view. */
  const showDay = (picked: Date) => {
    setParams({ view: 'list', day: dayKey(picked, tz), status: null });
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow space-y-6 overflow-auto">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                {t('title')}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{t('intro')}</p>
            </div>

            {data && account?.connected && (
              <div className="flex items-center gap-3">
                <QuotaChip used={data.quota.used} cap={data.quota.cap} />
                <Button onClick={() => startCompose(null)} className="gap-1.5">
                  <IconPlus className="size-4" />
                  {t('newPost')}
                </Button>
              </div>
            )}
          </header>

          <DataView
            data={data}
            error={error}
            // SWR keeps `isLoading` true across a month change even while it
            // hands back the previous month (that is what `keepPreviousData`
            // is for), so the skeleton is reserved for having no calendar at
            // all — otherwise the grid still vanishes on every navigation.
            isLoading={isLoading && !data}
            onRetry={refresh}
            errorMessage={t('loadError')}
            className={cn(
              'space-y-4 transition-opacity',
              isValidating && data && 'opacity-60',
            )}
          >
            {account && !account.connected ? (
              <ConnectFirstNotice />
            ) : (
              <>
                {failedPosts.length > 0 && (
                  <FailedBanner
                    posts={failedPosts}
                    onOpen={(post) => setOpenPost(post)}
                    onSeeAll={() =>
                      setParams({ view: 'list', status: 'failed', day: null })
                    }
                  />
                )}

                {/* Above the grid, where it is read before the reader starts
                    hunting through 42 empty cells for something to click. The
                    list says this its own way, with compose as the exit. */}
                {posts.length === 0 && view === 'calendar' && (
                  <p className="text-center text-sm text-slate-500">
                    {t('emptyMonth')}
                  </p>
                )}

                {/* One card for one month: the bar owns the month and the
                    shape, and only what is under it changes. */}
                <section className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-sm">
                  <PlannerMonthBar
                    viewMonth={viewMonth}
                    onChangeMonth={changeMonth}
                    view={view}
                    onChangeView={changeView}
                  />

                  {view === 'calendar' ? (
                    <PlannerCalendar
                      posts={posts}
                      viewMonth={viewMonth}
                      onPickDay={(picked) => startCompose(picked)}
                      onOpenPost={setOpenPost}
                      onShowDay={showDay}
                      canCompose={!!account?.connected}
                    />
                  ) : (
                    <PlannerPostList
                      posts={posts}
                      status={status}
                      day={dayScope}
                      onChangeStatus={(next) => setParams({ status: next })}
                      onClearDay={() => setParams({ day: null })}
                      onShowAll={() => setParams({ status: null, day: null })}
                      onOpenPost={setOpenPost}
                      onCompose={() => startCompose(null)}
                    />
                  )}
                </section>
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
          accountUsername={account?.username}
          onClose={() => setOpenPost(null)}
          onChanged={refresh}
        />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

/** Tailwind's `lg`, which is where a day cell stops being able to hold a caption. */
const COMPACT_VIEWPORT = '(max-width: 1023.98px)';

/**
 * Whether the screen is below `lg`, read from the same breakpoint the styles
 * use so the default view and the layout can never disagree.
 *
 * `useSyncExternalStore` rather than an effect: the server snapshot is a
 * deliberate "not compact", so the prerendered HTML is the desktop calendar and
 * a phone corrects itself on hydration instead of the two disagreeing mid-render.
 */
function useCompactViewport(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(COMPACT_VIEWPORT);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(COMPACT_VIEWPORT).matches,
    () => false,
  );
}

/**
 * Instagram accepts 100 API-published posts per account per 24h. Shown only as
 * it gets close to mattering — a counter reading "۲ از ۱۰۰" every day is noise,
 * but discovering the cap at the moment a post fails is worse.
 */
function QuotaChip({ used, cap }: { used: number; cap: number }) {
  const t = useTranslations('dashboard.planner');
  if (used < cap * 0.8) return null;

  return (
    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-100">
      {t('quota', { used, cap })}
    </span>
  );
}

function FailedBanner({
  posts,
  onOpen,
  onSeeAll,
}: {
  posts: ScheduledPost[];
  onOpen: (post: ScheduledPost) => void;
  /** Same failures, as a readable list — where the reasons are legible. */
  onSeeAll: () => void;
}) {
  const t = useTranslations('dashboard.planner');
  const locale = useLocale();
  const tz = useViewerTimeZone();

  return (
    <section className="rounded-2xl bg-red-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-red-800">
          <IconAlertTriangle className="size-4" />
          {t('failed.title', { count: posts.length })}
        </p>
        <button
          type="button"
          onClick={onSeeAll}
          className="text-xs font-medium text-red-800 underline underline-offset-4 transition hover:text-red-900"
        >
          {t('failed.seeAll')}
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {posts.map((post) => (
          <button
            key={post.id}
            type="button"
            onClick={() => onOpen(post)}
            className="rounded-full bg-white/70 px-3 py-1 text-xs text-red-800 transition hover:bg-white"
          >
            {t('failed.item', {
              date: formatSlotDate(post.scheduledAt, locale, tz),
            })}
          </button>
        ))}
      </div>
    </section>
  );
}

function ConnectFirstNotice() {
  const t = useTranslations('dashboard.planner');

  return (
    <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white">
        <IconCalendarPlus className="size-7" />
      </span>
      <h2 className="mt-4 font-bold text-slate-900">{t('connect.title')}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-600">
        {t('connect.body')}
      </p>
      <Link href="/dashboard/agency/instagram" className="mt-5 inline-block">
        <Button className="gap-2">
          <IconBrandInstagram className="size-5" />
          {t('connect.action')}
        </Button>
      </Link>
    </section>
  );
}
