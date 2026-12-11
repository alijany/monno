'use client';

import type { PartnerCommission } from '@/components/booking/booking.types';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView, Pagination } from '@/ui/molecules';
import { IconReceipt } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { usePartnerOrders } from './partner.api';
import {
  PARTNER_ORDERS_PAGE_SIZE,
  PartnerOrder,
  PartnerOrderListResponse,
} from './partner.types';

/**
 * Bookings attributed to the partner and what each earns (E10-9): the whole
 * of the "Sales and earnings" page. Every amount is the server's — the
 * commission rate applied to what the traveler paid — and this only formats
 * it. Nothing here identifies the traveler.
 */
export function PartnerSales() {
  const t = useTranslations('partner.orders');
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refresh } = usePartnerOrders(page);

  return (
    <div className="flex flex-col gap-4">
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
        <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
        {data && <EarningsTotals totals={data.totals} className="mt-4" />}
      </header>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        isEmpty={(value) => !value.items.length}
        onRetry={refresh}
        errorTitle={t('errorTitle')}
        emptyMessage={t('empty')}
        emptyIcon={<IconReceipt className="size-8 text-slate-300" aria-hidden />}
      >
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {data?.items.map((order) => (
            <OrderRow key={order.reference} order={order} />
          ))}
        </ul>
      </DataView>

      {data && (page > 1 || data.total > PARTNER_ORDERS_PAGE_SIZE) && (
        <Pagination
          itemPerPage={PARTNER_ORDERS_PAGE_SIZE}
          page={page}
          totalCount={data.total}
          onNavigate={(next) => {
            setPage(next);
            return '#';
          }}
        />
      )}
    </div>
  );
}

function useMoney() {
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  return (amount: number, currencyCode: string) =>
    `${format.number(amount, 'integer')} ${currencyName(currencyCode)}`;
}

/** What is pending and what is payable, over all of the partner's orders. */
export function EarningsTotals({
  totals,
  className,
}: {
  totals: PartnerOrderListResponse['totals'];
  className?: string;
}) {
  const t = useTranslations('partner.orders');
  const money = useMoney();
  return (
    <dl className={cn('grid gap-3 sm:grid-cols-2', className)}>
      <Total
        label={t('totals.pending')}
        hint={t('totals.pendingHint')}
        value={money(totals.pending, totals.currencyCode)}
      />
      <Total
        label={t('totals.payable')}
        hint={t('totals.payableHint')}
        value={money(totals.payable, totals.currencyCode)}
        emphasis
      />
    </dl>
  );
}

function Total({
  label,
  hint,
  value,
  emphasis = false,
}: {
  label: string;
  hint: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-xl px-3 py-2.5',
        emphasis ? 'bg-emerald-50/70' : 'bg-slate-50',
      )}
    >
      <dt
        className={cn(
          'text-[12px] font-semibold',
          emphasis ? 'text-emerald-800' : 'text-slate-700',
        )}
      >
        {label}
      </dt>
      <dd
        className={cn(
          'mt-1 text-[17px] font-bold',
          emphasis ? 'text-emerald-900' : 'text-slate-900',
        )}
      >
        {value}
      </dd>
      <dd className="mt-0.5 text-[11px] leading-5 text-slate-600">{hint}</dd>
    </div>
  );
}

/**
 * One attributed order. `compact` drops the date and traveler facts, for the
 * recent-sales list on the partner's home.
 */
export function OrderRow({
  order,
  compact = false,
}: {
  order: PartnerOrder;
  compact?: boolean;
}) {
  const t = useTranslations('partner.orders');
  const tBooking = useTranslations('booking');
  const format = useFormatter();
  const day = (iso: string) => format.dateTime(new Date(iso), 'short');
  const rate = format.number(order.commissionBasisPoints / 10_000, {
    style: 'percent',
    maximumFractionDigits: 2,
  });

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between lg:p-5">
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold leading-snug text-slate-900">
          <bdi>{order.tour.title ?? t('tourUnknown')}</bdi>
        </h3>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] text-slate-600">
          <bdi dir="ltr" className="font-mono">
            {order.reference}
          </bdi>
          <span aria-hidden>·</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
            {tBooking(`status.${order.status}`)}
          </span>
        </p>
        {!compact && (
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <Fact label={t('bookedAt')} value={day(order.createdAt)} />
          <Fact
            label={t('departure')}
            value={order.departureDate ? day(order.departureDate) : t('departureUnknown')}
          />
          <Fact
            label={t('travelers')}
            value={tBooking('orders.travelers', { count: order.travelerCount })}
          />
        </dl>
        )}
      </div>
      <CommissionBox commission={order.commission} rate={rate} />
    </li>
  );
}

const COMMISSION_TONE: Record<PartnerCommission['state'], string> = {
  awaiting_price: 'bg-slate-50 text-slate-700',
  unpaid: 'bg-slate-50 text-slate-800',
  pending: 'bg-amber-50 text-amber-900',
  payable: 'bg-emerald-50 text-emerald-900',
  none: 'bg-slate-50 text-slate-500',
};

function CommissionBox({
  commission,
  rate,
}: {
  commission: PartnerCommission;
  rate: string;
}) {
  const t = useTranslations('partner.orders.commission');
  const money = useMoney();
  const amount =
    commission.amountMinor == null
      ? ''
      : money(commission.amountMinor, commission.currencyCode);

  return (
    <div
      className={cn(
        'shrink-0 rounded-xl px-3 py-2.5 sm:w-56',
        COMMISSION_TONE[commission.state],
      )}
    >
      <p className="text-[11px] font-semibold opacity-80">
        {t('label', { rate })}
      </p>
      <p className="mt-1 text-[14px] font-bold leading-6">
        {t(`state.${commission.state}`, { amount })}
      </p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-slate-800">{value}</dd>
    </div>
  );
}
