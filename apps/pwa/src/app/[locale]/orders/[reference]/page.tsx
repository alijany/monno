'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import {
  BookingDisclosure,
  CancellationPolicy,
} from '@/components/booking/booking.component.disclosure';
import { tourOrderTone } from '@/components/booking/booking.constants';
import { RootLayout } from '@/components/layout/layout.component.root';
import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Modal } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconArrowRight, IconClockHour4, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { use, useState } from 'react';
import { toast } from 'react-toastify';
import { useCancelMyOrder, useMyOrder } from '../orders.api';
import { TravelerTourOrder } from '../orders.types';

/**
 * One booking, as its traveler follows it (E10-7): where it stands, the
 * quoted total and deadline once the agency confirms, the agency and
 * Veravoy's role, the accepted policy, the support route with the reference,
 * and cancel while nothing is paid. Payment arrives with brief 034.
 */
export default function OrderPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = use(params);
  return (
    <ProtectedRoute>
      <RootLayout>
        <OrderScreen reference={decodeURIComponent(reference)} />
      </RootLayout>
    </ProtectedRoute>
  );
}

function OrderScreen({ reference }: { reference: string }) {
  const t = useTranslations('booking.orders');
  const { data, error, isLoading, refresh, mutate } = useMyOrder(reference);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <Link
        href="/orders"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <IconArrowRight className="size-4 ltr:rotate-180" aria-hidden />
        {t('back')}
      </Link>
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
        errorMessage={t('detailLoadError')}
        className="mt-2 flex flex-col gap-4"
      >
        {data && (
          <OrderBody
            order={data}
            onChanged={(next) => mutate(next, { revalidate: false })}
          />
        )}
      </DataView>
    </div>
  );
}

function OrderBody({
  order,
  onChanged,
}: {
  order: TravelerTourOrder;
  onChanged: (next: TravelerTourOrder) => void;
}) {
  const t = useTranslations('booking');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const [confirming, setConfirming] = useState(false);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <>
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 dir="auto" className="min-w-0 break-words text-xl font-black text-brand-ink lg:text-2xl">
            {order.tour.title ?? t('orders.tourUnknown')}
          </h1>
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
              tourOrderTone[order.status],
            )}
          >
            {t(`status.${order.status}`)}
          </span>
        </div>
        <p className="mt-1 text-[12px] text-slate-500">
          {t.rich('orders.reference', {
            reference: order.reference,
            code: (chunks) => (
              <span dir="ltr" className="font-mono font-semibold text-slate-700">
                {chunks}
              </span>
            ),
          })}
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-700">
          {t(`orders.explain.${order.status}`)}
        </p>

        {order.amountMinor != null && (
          <div className="mt-4 rounded-xl bg-canvas p-3">
            <p className="text-[11px] text-slate-500">{t('orders.amount')}</p>
            <p className="text-2xl font-black tracking-tight text-slate-900">
              {format.number(order.amountMinor, 'integer')}{' '}
              <span className="text-sm font-medium text-slate-500">
                {currencyName(order.currencyCode ?? 'IRT')}
              </span>
            </p>
            {order.paymentDeadline &&
              (order.status === 'confirmed' || order.status === 'awaiting_payment') && (
                <p className="mt-1 flex items-center gap-1.5 text-[13px] text-slate-700">
                  <IconClockHour4 className="size-4 text-primary-700" aria-hidden />
                  <time dateTime={order.paymentDeadline}>
                    {t('orders.deadline', { when: when(order.paymentDeadline) })}
                  </time>
                </p>
              )}
          </div>
        )}

        {order.status === 'declined' && order.declineReason && (
          <div className="mt-4 rounded-xl bg-rose-50 p-3 text-[13px] text-rose-800 ring-1 ring-rose-100">
            <p className="font-semibold">{t(`declineReasons.${order.declineReason}`)}</p>
            {order.declineNote && (
              <p dir="auto" className="mt-1 whitespace-pre-wrap text-start">
                {order.declineNote}
              </p>
            )}
          </div>
        )}

        {order.canCancel && (
          <div className="mt-4">
            <Button variant="outline" onClick={() => setConfirming(true)} className="gap-1.5">
              <IconX className="size-4" aria-hidden />
              {t('orders.cancel')}
            </Button>
          </div>
        )}
      </header>

      <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <h2 className="text-[15px] font-bold text-slate-900">{t('orders.details')}</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <Fact label={t('orders.agency')} value={<bdi>{order.agencyName}</bdi>} />
          {order.variantLabel && (
            <Fact label={t('orders.hotel')} value={<bdi>{order.variantLabel}</bdi>} />
          )}
          <Fact label={t('orders.party')} value={t('orders.travelers', { count: order.travelerCount })} />
          {order.tour.departureDate && (
            <Fact
              label={t('orders.departure')}
              value={format.dateTime(new Date(order.tour.departureDate), 'full')}
            />
          )}
          <Fact label={t('orders.placed')} value={when(order.createdAt)} />
          <Fact label={t('orders.path')} value={t(`path.${order.path}`)} />
        </dl>
        {order.travelerNote && (
          <p dir="auto" className="mt-3 whitespace-pre-wrap border-t border-line pt-3 text-start text-[13px] text-slate-600">
            {order.travelerNote}
          </p>
        )}
        {order.tour.id && (
          <Link
            href={`/tours/${order.tour.id}`}
            className="mt-3 inline-flex min-h-11 items-center text-[13px] font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4"
          >
            {t('orders.viewTour')}
          </Link>
        )}
      </section>

      <BookingDisclosure agencyName={order.agencyName} reference={order.reference} />

      <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <CancellationPolicy />
      </section>

      {confirming && (
        <CancelModal
          order={order}
          onClose={() => setConfirming(false)}
          onCanceled={(next) => {
            onChanged(next);
            setConfirming(false);
          }}
        />
      )}
    </>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-slate-800">{value}</dd>
    </div>
  );
}

function CancelModal({
  order,
  onClose,
  onCanceled,
}: {
  order: TravelerTourOrder;
  onClose: () => void;
  onCanceled: (next: TravelerTourOrder) => void;
}) {
  const t = useTranslations('booking.orders');
  const errorMessage = useApiErrorMessage();
  const cancel = useCancelMyOrder(order.reference);
  const [error, setError] = useState<string | null>(null);

  const onConfirm = async () => {
    setError(null);
    try {
      onCanceled(await cancel.submit({}));
      toast.success(t('canceled'));
    } catch (cause) {
      setError(errorMessage(cause, t('cancelError')));
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="lg:min-w-[420px]">
      <div className="flex flex-col gap-4 bg-white p-5">
        <h2 className="text-[15px] font-bold text-slate-900">{t('cancelTitle')}</h2>
        <p className="text-sm leading-6 text-slate-600">{t('cancelBody')}</p>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={onConfirm} disabled={cancel.isLoading}>
            {cancel.isLoading ? t('canceling') : t('confirmCancel')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('keep')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
