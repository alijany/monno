'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { tourOrderTone } from '@/components/booking/booking.constants';
import { RootLayout } from '@/components/layout/layout.component.root';
import { Link } from '@/i18n/i18n.navigation';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconChevronLeft, IconTicket } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useMyOrders } from './orders.api';
import { TravelerTourOrder } from './orders.types';

const PAGE_SIZE = 20;

/** The signed-in traveler's bookings, newest first (E10-7). */
export default function OrdersPage() {
  return (
    <ProtectedRoute>
      <RootLayout>
        <OrdersScreen />
      </RootLayout>
    </ProtectedRoute>
  );
}

function OrdersScreen() {
  const t = useTranslations('booking.orders');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { data, error, isLoading, isValidating, refresh } = useMyOrders(limit);
  const shown = data?.items.length ?? 0;

  return (
    <div className="container mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <h1 className="text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-2xl">
        {t('title')}
      </h1>
      <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading && !data}
        onRetry={refresh}
        errorMessage={t('loadError')}
        className="mt-5"
      >
        {shown === 0 ? (
          <div className="rounded-2xl border border-line bg-white px-5 py-8 text-center">
            <IconTicket className="mx-auto size-10 text-slate-300" aria-hidden />
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">{t('empty')}</p>
            <Link href="/" className="mt-4 inline-block">
              <Button size="sm">{t('browse')}</Button>
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {data?.items.map((order) => <OrderRow key={order.reference} order={order} />)}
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
    </div>
  );
}

function OrderRow({ order }: { order: TravelerTourOrder }) {
  const t = useTranslations('booking');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();

  return (
    <li>
      <Link
        href={`/orders/${order.reference}`}
        className="flex min-h-11 items-center gap-3 p-4 transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none lg:p-5"
      >
        <div className="min-w-0 grow">
          <div className="flex flex-wrap items-center gap-2">
            <span dir="auto" className="min-w-0 truncate font-semibold text-slate-900">
              {order.tour.title ?? t('orders.tourUnknown')}
            </span>
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                tourOrderTone[order.status],
              )}
            >
              {t(`status.${order.status}`)}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-slate-500">
            <span dir="ltr" className="font-mono">{order.reference}</span>
            <span aria-hidden>·</span>
            <bdi>{order.agencyName}</bdi>
            <span aria-hidden>·</span>
            <span>{t('orders.travelers', { count: order.travelerCount })}</span>
            {order.amountMinor != null && (
              <>
                <span aria-hidden>·</span>
                <span className="whitespace-nowrap">
                  {format.number(order.amountMinor, 'integer')}{' '}
                  {currencyName(order.currencyCode ?? 'IRT')}
                </span>
              </>
            )}
          </p>
        </div>
        <IconChevronLeft className="size-4 shrink-0 text-slate-400 ltr:rotate-180" aria-hidden />
      </Link>
    </li>
  );
}
