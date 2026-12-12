'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconPlaneDeparture, IconTicket, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useMyAgency } from '../agency/agency.api';
import { can } from '../agency/agency.types';
import { useAgencyBookings } from './bookings.api';
import { BookingRow } from './bookings.component.row';
import { BookingSettingsCard } from './bookings.component.settings';
import { bookingsListPath } from './bookings.links';
import {
  AgencyBookingListResponse,
  BOOKING_VIEWS,
  BookingListFilter,
  BookingView,
} from './bookings.types';

const PAGE_SIZE = 20;

const parseView = (value: string | null): BookingView | undefined =>
  BOOKING_VIEWS.find((view) => view === value);

const parseId = (value: string | null) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
};

/**
 * Travelers' bookings of this agency's tours (E10-7), by what the agency has to
 * do with them: answer, wait for the traveler's payment, run the trip, or
 * nothing. A paid booking awaiting the agency's decision sits with quote
 * requests, because both are the agency's move and the first one has a clock.
 *
 * The view, tour and date live in the URL, so the dashboard card, the tour
 * page and a booking's back link all land on the list they mean. How new
 * bookings arrive (instant checkout) is set here too, above the list it shapes.
 */
export default function BookingsPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        {/* `useSearchParams` needs a Suspense boundary in the App Router. */}
        <Suspense fallback={null}>
          <BookingsScreen />
        </Suspense>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function BookingsScreen() {
  const t = useTranslations('dashboard.bookings');
  const router = useRouter();
  const search = useSearchParams();
  const requestedView = parseView(search.get('view'));
  const tourId = parseId(search.get('tour'));
  const departureId = tourId ? parseId(search.get('departure')) : undefined;
  const filter: BookingListFilter = {
    view: requestedView ?? 'action',
    tourId,
    departureId,
  };
  const listPath = bookingsListPath(filter);

  // More rows are asked for per list; a different list starts at one page.
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [limitFor, setLimitFor] = useState(listPath);
  if (limitFor !== listPath) {
    setLimitFor(listPath);
    setLimit(PAGE_SIZE);
  }

  const { data: agency, isLoading: agencyLoading } = useMyAgency();
  const hasAgency = !!agency?.membership;
  const { data, error, isLoading, isValidating, refresh } = useAgencyBookings(
    filter,
    limit,
    hasAgency,
  );

  const go = (next: Partial<BookingListFilter>) =>
    router.replace(bookingsListPath({ ...filter, ...next }), { scroll: false });

  // Opened for one tour or date without naming a view (the seats row, say):
  // show the first view that has its bookings rather than an empty one.
  const fallbackView =
    !requestedView && tourId && data && data.counts.action === 0
      ? BOOKING_VIEWS.find((view) => data.counts[view] > 0)
      : undefined;
  useEffect(() => {
    if (fallbackView) {
      router.replace(bookingsListPath({ ...filter, view: fallbackView }), {
        scroll: false,
      });
    }
    // Only when the answer arrives; `filter` is rebuilt every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallbackView]);

  const shown = data?.items.length ?? 0;

  return (
    <div className="flex grow flex-col gap-4 overflow-auto pb-2">
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
        <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
      </header>

      {!agencyLoading && !hasAgency ? (
        <section className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
          <p className="text-sm leading-6 text-slate-600">{t('noAgency')}</p>
          <Link href="/dashboard/agency" className="mt-4 inline-block">
            <Button size="sm">{t('noAgencyAction')}</Button>
          </Link>
        </section>
      ) : (
        <>
          {/* The agency default; a list narrowed to one tour may not follow it. */}
          {agency?.agency && !tourId && (
            <BookingSettingsCard
              agency={agency.agency}
              canManage={can(agency.membership, 'partner-offer:write')}
            />
          )}
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-2">
            {tourId && (
              <ScopeChip
                tourId={tourId}
                scope={data?.scope}
                onClear={() => go({ tourId: undefined, departureId: undefined })}
              />
            )}
            <ViewTabs
              view={filter.view}
              counts={data?.counts}
              onSelect={(view) => go({ view })}
            />
          </div>

          <section className="grow">
            <DataView
              data={data}
              error={error}
              isLoading={(isLoading || agencyLoading) && !data}
              onRetry={refresh}
              errorMessage={t('loadError')}
              className={cn(
                'transition-opacity duration-200 ease-out',
                isValidating && data && 'opacity-60',
              )}
            >
              {data && shown === 0 ? (
                <EmptyView
                  data={data}
                  view={filter.view}
                  scoped={!!tourId}
                  onSelect={(view) => go({ view })}
                />
              ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
                  {data?.items.map((booking) => (
                    <BookingRow
                      key={booking.reference}
                      booking={booking}
                      from={listPath}
                      hideTour={!!tourId}
                    />
                  ))}
                </ul>
              )}
              {data && shown < data.total && (
                <div className="pt-3 text-center">
                  <Button
                    variant="outline"
                    disabled={isValidating}
                    onClick={() => setLimit((current) => current + PAGE_SIZE)}
                  >
                    {t('showMore', { shown, total: data.total })}
                  </Button>
                </div>
              )}
            </DataView>
          </section>
        </>
      )}
    </div>
  );
}

/**
 * Four views in a grid that never scrolls sideways: two by two on a phone,
 * one row from `sm`. The count on «Needs your answer» is the one that asks for
 * attention, so only it takes the brand tone.
 */
function ViewTabs({
  view,
  counts,
  onSelect,
}: {
  view: BookingView;
  counts?: AgencyBookingListResponse['counts'];
  onSelect: (view: BookingView) => void;
}) {
  const t = useTranslations('dashboard.bookings');
  const format = useFormatter();

  return (
    <div role="group" aria-label={t('viewLabel')} className="grid grid-cols-2 gap-1 sm:grid-cols-4">
      {BOOKING_VIEWS.map((value) => {
        const count = counts?.[value];
        const selected = view === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(value)}
            className={cn(
              'flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              selected ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-canvas',
            )}
          >
            <span className="truncate">{t(`views.${value}`)}</span>
            {count != null && (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[11px]',
                  value === 'action' && count > 0
                    ? 'bg-primary text-primary-ink'
                    : 'bg-white text-slate-500 ring-1 ring-line',
                )}
              >
                {format.number(count)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The tour (and date) the list is narrowed to, with a way out. */
function ScopeChip({
  tourId,
  scope,
  onClear,
}: {
  tourId: number;
  scope?: AgencyBookingListResponse['scope'];
  onClear: () => void;
}) {
  const t = useTranslations('dashboard.bookings.scope');
  const format = useFormatter();
  const title = scope?.tour.title ?? t('tourFallback');
  const date = scope?.departure?.departureDate
    ? format.dateTime(new Date(scope.departure.departureDate), 'full')
    : null;

  return (
    <div className="flex items-center gap-2 rounded-xl bg-slate-50 ps-3">
      <IconPlaneDeparture className="size-4 shrink-0 text-slate-400" aria-hidden />
      <p className="min-w-0 grow truncate text-[13px] text-slate-700">
        <span className="text-slate-500">{t('label')} </span>
        <Link
          href={`/dashboard/my-tours/${tourId}`}
          className="font-medium text-slate-900 underline decoration-line underline-offset-4 hover:decoration-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <bdi>{title}</bdi>
        </Link>
        {date && (
          <>
            <span aria-hidden> · </span>
            <bdi>{date}</bdi>
          </>
        )}
      </p>
      <button
        type="button"
        onClick={onClear}
        aria-label={t('clear')}
        className="flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-white hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <IconX className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/**
 * What an empty view means. No bookings at all says where they come from;
 * an empty «Needs your answer» is good news and points at what is next.
 */
function EmptyView({
  data,
  view,
  scoped,
  onSelect,
}: {
  data: AgencyBookingListResponse;
  view: BookingView;
  scoped: boolean;
  onSelect: (view: BookingView) => void;
}) {
  const t = useTranslations('dashboard.bookings');
  const format = useFormatter();
  const none = BOOKING_VIEWS.every((each) => data.counts[each] === 0);
  const next = BOOKING_VIEWS.find((each) => each !== view && data.counts[each] > 0);

  return (
    <div className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
      <IconTicket className="mx-auto size-10 text-slate-300" aria-hidden />
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
        {none
          ? scoped
            ? t('emptyTour')
            : t('emptyAll')
          : t(`emptyView.${view}`)}
      </p>
      {none && !scoped && (
        <Link href="/dashboard/my-tours" className="mt-4 inline-block">
          <Button size="sm" variant="outline">
            {t('emptyAllAction')}
          </Button>
        </Link>
      )}
      {next && (
        <Button
          size="sm"
          variant="outline"
          className="mt-4"
          onClick={() => onSelect(next)}
        >
          {t('emptyNext', {
            view: t(`views.${next}`),
            count: format.number(data.counts[next]),
          })}
        </Button>
      )}
    </div>
  );
}
