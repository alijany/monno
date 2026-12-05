'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { CancellationPolicy } from '@/components/booking/booking.component.cancellation-policy';
import { BookingDisclosure } from '@/components/booking/booking.component.disclosure';
import { PriceConversion } from '@/components/booking/booking.component.price-conversion';
import { tourOrderTone } from '@/components/booking/booking.constants';
import { RootLayout } from '@/components/layout/layout.component.root';
import { useViewerTimeZone } from '@/i18n/i18n.hook.viewer-time-zone';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Modal } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconArrowRight,
  IconCircleCheck,
  IconClockHour4,
  IconCreditCard,
  IconReceiptRefund,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { use, useState } from 'react';
import { toast } from 'react-toastify';
import { useCancelMyOrder, useMyOrder, useStartPayment } from '../orders.api';
import { TravelerTourOrder } from '../orders.types';

/**
 * One booking, as its traveler follows it (E10-7, E10-8): where it stands,
 * the total and deadline, checkout with its disclosures while payment is
 * open, the receipt once paid, and the refund while one is pending or done.
 * The agency and Monno's role, the accepted policy and the support route
 * with the reference stay on the page in every state.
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

/**
 * Which explanation the order shows. A paid order splits on the agency's final
 * confirmation; everything else is its status.
 */
type Stage =
  | Exclude<TravelerTourOrder['status'], 'paid'>
  | 'paid_awaiting'
  | 'booked';

function stageOf(order: TravelerTourOrder): Stage {
  if (order.status !== 'paid') return order.status;
  return order.finalConfirmedAt ? 'booked' : 'paid_awaiting';
}

/** Checkout is open while the payable is and its deadline has not passed. */
function isPayable(order: TravelerTourOrder, now: Date) {
  return (
    (order.status === 'awaiting_payment' || order.status === 'confirmed') &&
    order.payableStatus === 'open' &&
    !!order.paymentDeadline &&
    new Date(order.paymentDeadline) > now
  );
}

/** Formats an instant in the viewer's own zone, as the brief requires for deadlines. */
function useWhen() {
  const format = useFormatter();
  const timeZone = useViewerTimeZone();
  return (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    });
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
  const when = useWhen();
  const now = useNow({ updateInterval: 30_000 });
  const [confirming, setConfirming] = useState(false);
  const stage = stageOf(order);
  const payable = isPayable(order, now);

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
          {t(`orders.explain.${stage}`)}
        </p>

        {order.amountMinor != null && !order.paidAt && (
          <div className="mt-4 rounded-xl bg-canvas p-3">
            <p className="text-[11px] text-slate-500">{t('orders.amount')}</p>
            <p className="text-2xl font-black tracking-tight text-slate-900">
              {format.number(order.amountMinor, 'integer')}{' '}
              <span className="text-sm font-medium text-slate-500">
                {currencyName(order.currencyCode ?? 'IRT')}
              </span>
            </p>
            <PriceConversion pricing={order} className="mt-1" />
            {order.paymentDeadline && payable && (
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-slate-700">
                <IconClockHour4 className="size-4 text-primary-700" aria-hidden />
                <time dateTime={order.paymentDeadline}>
                  {t('orders.deadline', { when: when(order.paymentDeadline) })}
                </time>
                <span className="text-slate-500">
                  ({format.relativeTime(new Date(order.paymentDeadline), now)})
                </span>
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

      {payable && <Checkout order={order} />}
      {order.paidAt && <Receipt order={order} stage={stage} />}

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

/**
 * Pay on this page. The disclosures (agency, Monno's role, support, amount,
 * policy) are all on the page above and below this block, before the Pay
 * action; this block adds what only matters while paying. One idempotency key
 * per mounted checkout: a double click resumes the same attempt, and coming
 * back after a failed payment starts a fresh one.
 */
function Checkout({ order }: { order: TravelerTourOrder }) {
  const t = useTranslations('booking.checkout');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  // Rendered only while the payable is open, so it exists.
  const start = useStartPayment(order.payablePublicId!);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const method = order.paymentMethods[0];
  const busy = start.isLoading || leaving;

  const onPay = async () => {
    if (!accepted) {
      setError(t('acceptRequired'));
      return;
    }
    if (!method) return;
    setError(null);
    try {
      const attempt = await start.submit({ method, idempotencyKey });
      setLeaving(true);
      if (attempt.redirectUrl) {
        window.location.assign(attempt.redirectUrl);
      } else {
        router.push(`/payments/attempts/${attempt.publicId}`);
      }
    } catch (cause) {
      setError(errorMessage(cause, t('error')));
    }
  };

  return (
    <section
      aria-labelledby="checkout-title"
      className="rounded-2xl border-2 border-primary-200 bg-white p-4 lg:p-5"
    >
      <h2 id="checkout-title" className="flex items-center gap-2 text-[15px] font-bold text-slate-900">
        <IconCreditCard className="size-5 text-primary-700" aria-hidden />
        {t('title')}
      </h2>
      <ul className="mt-3 flex list-disc flex-col gap-1.5 ps-5 text-[13px] leading-6 text-slate-700">
        <li>
          {t.rich('total', {
            amount: format.number(order.amountMinor ?? 0, 'integer'),
            currency: currencyName(order.currencyCode ?? 'IRT'),
            b: (chunks) => <b className="text-slate-900">{chunks}</b>,
          })}
        </li>
        <li>
          {t.rich('agency', {
            agency: order.agencyName,
            b: (chunks) => <bdi className="font-semibold text-slate-900">{chunks}</bdi>,
          })}
        </li>
        {order.path === 'immediate' ? (
          <li>{t('finalWindow', { hours: order.finalDecisionHours })}</li>
        ) : (
          <li>{t('quoteFinal')}</li>
        )}
        <li>{t('policy')}</li>
      </ul>

      {method ? (
        <>
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-[13px] leading-relaxed text-slate-700 focus-within:ring-2 focus-within:ring-primary">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => {
                setAccepted(event.target.checked);
                setError(null);
              }}
              aria-invalid={!!error && !accepted}
              className="mt-0.5 size-4 shrink-0 accent-primary-700"
            />
            <span>
              {t.rich('accept', {
                terms: (chunks) => (
                  <Link
                    href="/terms"
                    target="_blank"
                    className="font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </span>
          </label>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {error}
            </p>
          )}
          <Button onClick={onPay} disabled={busy} className="mt-3 w-full gap-1.5 sm:w-auto">
            <IconCreditCard className="size-4" aria-hidden />
            {busy
              ? t('paying')
              : t('pay', {
                  amount: format.number(order.amountMinor ?? 0, 'integer'),
                  currency: currencyName(order.currencyCode ?? 'IRT'),
                })}
          </Button>
        </>
      ) : (
        <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800 ring-1 ring-amber-100">
          {t('unavailable')}
        </p>
      )}
    </section>
  );
}

/** The receipt, and the refund while one is pending or done. */
function Receipt({ order, stage }: { order: TravelerTourOrder; stage: Stage }) {
  const t = useTranslations('booking.receipt');
  const tBooking = useTranslations('booking');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const when = useWhen();
  const currency = currencyName(order.currencyCode ?? 'IRT');
  const money = (amount: number) => `${format.number(amount, 'integer')} ${currency}`;
  const refunding = stage === 'refund_pending' || stage === 'refunded';

  const headline = (() => {
    switch (stage) {
      case 'booked':
        return { icon: IconCircleCheck, tone: 'text-emerald-700', title: t('booked') };
      case 'paid_awaiting':
        return { icon: IconClockHour4, tone: 'text-sky-700', title: t('awaiting') };
      case 'refund_pending':
        return { icon: IconReceiptRefund, tone: 'text-amber-700', title: t('refundPending') };
      default:
        return { icon: IconReceiptRefund, tone: 'text-slate-700', title: t('refunded') };
    }
  })();
  const Icon = headline.icon;

  return (
    <section
      aria-labelledby="receipt-title"
      className="rounded-2xl border border-line bg-white p-4 lg:p-5"
    >
      <h2 id="receipt-title" className={cn('flex items-center gap-2 text-[15px] font-bold', headline.tone)}>
        <Icon className="size-5" aria-hidden />
        {headline.title}
      </h2>

      {stage === 'paid_awaiting' && order.finalDecisionDeadline && (
        <p className="mt-2 text-[13px] leading-6 text-slate-700">
          {t('awaitingBody', { when: when(order.finalDecisionDeadline) })}
        </p>
      )}

      {refunding && (
        <div className="mt-3 rounded-xl bg-canvas p-3 text-[13px] leading-6 text-slate-700">
          <p className="font-semibold text-slate-900">
            {order.refundReason === 'agency_timeout'
              ? t('reasonTimeout')
              : t('reasonDeclined')}
          </p>
          {order.refundReason === 'agency_declined' && order.declineReason && (
            <p>{tBooking(`declineReasons.${order.declineReason}`)}</p>
          )}
          {order.declineNote && (
            <p dir="auto" className="mt-1 whitespace-pre-wrap text-start">
              {order.declineNote}
            </p>
          )}
          {stage === 'refund_pending' ? (
            <p className="mt-2">
              {t('pendingBody', { amount: money(order.refundAmountMinor ?? 0) })}
            </p>
          ) : (
            <dl className="mt-2 grid gap-2 sm:grid-cols-3">
              <Fact label={t('refundAmount')} value={money(order.refundAmountMinor ?? 0)} />
              {order.refundedAt && (
                <Fact label={t('refundedAt')} value={when(order.refundedAt)} />
              )}
              {order.refundTransferReference && (
                <Fact
                  label={t('transferReference')}
                  value={
                    <span dir="ltr" className="font-mono font-semibold">
                      {order.refundTransferReference}
                    </span>
                  }
                />
              )}
            </dl>
          )}
        </div>
      )}

      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <Fact
          label={t('reference')}
          value={
            <span dir="ltr" className="font-mono font-semibold">
              {order.reference}
            </span>
          }
        />
        <Fact label={t('amountPaid')} value={money(order.amountMinor ?? 0)} />
        {order.paidAt && <Fact label={t('paidAt')} value={when(order.paidAt)} />}
        <Fact label={t('agency')} value={<bdi>{order.agencyName}</bdi>} />
      </dl>
      <p className="mt-3 text-[12px] leading-5 text-slate-500">{t('role')}</p>
      <p className="mt-3 border-t border-line pt-3 text-[13px] leading-6 text-slate-700">
        {t.rich('routes', {
          support: (chunks) => (
            <a
              href="#booking-disclosure-title"
              className="font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4"
            >
              {chunks}
            </a>
          ),
        })}
      </p>
    </section>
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
