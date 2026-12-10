'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { TourOrderDeclineReason } from '@/components/booking/booking.constants';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { PriceConversion } from '@/components/booking/booking.component.price-conversion';
import { isolate } from '@/libs/format/format.bidi';
import { priceText } from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, Modal } from '@/ui/atoms';
import { CurrencyInput } from '@/ui/atoms/ui.currency-input';
import { DataView } from '@/ui/molecules';
import {
  IconArrowRight,
  IconCheck,
  IconClockHour4,
  IconPhone,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useParams, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useId, useState } from 'react';
import { toast } from 'react-toastify';
import { useMyAgency } from '../../agency/agency.api';
import { can } from '../../agency/agency.types';
import {
  useAgencyBooking,
  useConfirmBooking,
  useDeclineBooking,
  useFinalDeclineBooking,
  useFinalizeBooking,
  useRefreshBookings,
} from '../bookings.api';
import { useBookingStatus } from '../bookings.component.row';
import { safeReturnPath } from '../bookings.links';
import {
  AgencyBookingDetail,
  BOOKING_AMOUNT_MAX,
  BOOKING_DEADLINE_HOURS,
  BOOKING_DECLINE_NOTE_MAX,
  BOOKING_DECLINE_REASONS,
} from '../bookings.types';

/**
 * One booking (E10-7, E10-8). A quote request is confirmed with the final
 * toman total and a payment deadline, or declined with a reason. A paid
 * immediate booking is confirmed at its paid price or declined before its
 * final-decision deadline; a decline or a missed deadline refunds the
 * traveler in full. The traveler is told by SMS each time. Reads need agency
 * read; deciding needs `booking:write` and an active agency.
 */
export default function BookingPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        {/* `useSearchParams` needs a Suspense boundary in the App Router. */}
        <Suspense fallback={null}>
          <BookingScreen />
        </Suspense>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

/**
 * Back goes where the booking was opened from — a list view, the tour page or
 * the dashboard — when that is a dashboard path; otherwise to all bookings
 * (a notification's link carries no origin).
 */
function useBackLink() {
  const t = useTranslations('dashboard.bookings');
  const from = safeReturnPath(useSearchParams().get('from'));
  if (!from || from.startsWith('/dashboard/bookings')) {
    return { href: from ?? '/dashboard/bookings', label: t('back') };
  }
  if (from.startsWith('/dashboard/my-tours/')) {
    return { href: from, label: t('backToTour') };
  }
  return { href: from, label: t('backGeneric') };
}

function BookingScreen() {
  const t = useTranslations('dashboard.bookings');
  const back = useBackLink();
  const refreshLists = useRefreshBookings();
  const params = useParams<{ reference: string }>();
  const reference = decodeURIComponent(params.reference);
  const { data, error, isLoading, refresh, mutate } = useAgencyBooking(reference);
  const { data: agency } = useMyAgency();
  const suspended = agency?.agency?.status === 'suspended';
  const canWrite = can(agency?.membership, 'booking:write') && !suspended;

  return (
    <div className="flex grow flex-col gap-4 overflow-auto pb-2">
      <Link
        href={back.href}
        className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-lg px-2 text-[13px] font-medium text-slate-600 transition-colors duration-200 ease-out hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <IconArrowRight className="size-4 ltr:rotate-180" aria-hidden />
        {back.label}
      </Link>
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
        errorMessage={t('detailLoadError')}
        className="flex flex-col gap-4"
      >
        {data && (
          <BookingBody
            booking={data}
            canWrite={canWrite}
            suspended={suspended}
            onChanged={(next) => {
              mutate(next, { revalidate: false });
              // The decision moved it to another view; the badge and
              // the dashboard card count it too.
              refreshLists();
            }}
          />
        )}
      </DataView>
    </div>
  );
}

function BookingBody({
  booking,
  canWrite,
  suspended,
  onChanged,
}: {
  booking: AgencyBookingDetail;
  canWrite: boolean;
  suspended: boolean;
  onChanged: (next: AgencyBookingDetail) => void;
}) {
  const t = useTranslations('dashboard.bookings');
  const tBooking = useTranslations('booking');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const status = useBookingStatus()(booking);
  const [modal, setModal] = useState<
    'confirm' | 'decline' | 'finalize' | 'finalDecline' | null
  >(null);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const pending = booking.status === 'requested';
  const awaitingFinal =
    booking.status === 'paid' &&
    !booking.finalConfirmedAt &&
    !!booking.finalDecisionDeadline &&
    new Date(booking.finalDecisionDeadline) > new Date();
  const explainKey =
    booking.status === 'paid'
      ? booking.finalConfirmedAt
        ? 'paid_final'
        : 'paid_awaiting'
      : booking.status;

  return (
    <>
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 dir="auto" className="break-words text-xl font-bold text-slate-900 lg:text-2xl">
                {booking.tour.id != null ? (
                  <Link
                    href={`/dashboard/my-tours/${booking.tour.id}`}
                    className="underline decoration-line decoration-2 underline-offset-[6px] transition-colors hover:decoration-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {booking.tour.title ?? t('tourUnknown')}
                  </Link>
                ) : (
                  booking.tour.title ?? t('tourUnknown')
                )}
              </h1>
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                  status.tone,
                )}
              >
                {status.label}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-slate-500">
              <span dir="ltr" className="font-mono">{booking.reference}</span>
              {' · '}
              <time dateTime={booking.createdAt}>{when(booking.createdAt)}</time>
            </p>
          </div>
          {canWrite && pending && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setModal('confirm')} className="gap-1.5">
                <IconCheck className="size-4" aria-hidden />
                {t('confirm')}
              </Button>
              <Button variant="outline" onClick={() => setModal('decline')} className="gap-1.5">
                <IconX className="size-4" aria-hidden />
                {t('decline')}
              </Button>
            </div>
          )}
          {canWrite && awaitingFinal && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setModal('finalize')} className="gap-1.5">
                <IconCheck className="size-4" aria-hidden />
                {t('finalize')}
              </Button>
              <Button variant="outline" onClick={() => setModal('finalDecline')} className="gap-1.5">
                <IconX className="size-4" aria-hidden />
                {t('decline')}
              </Button>
            </div>
          )}
        </div>
        <p className="mt-3 text-[13px] leading-6 text-slate-600">
          {t(`explain.${explainKey}`)}
        </p>
        {awaitingFinal && (
          <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-sky-50 px-3 py-2.5 text-[13px] font-medium text-sky-800 ring-1 ring-sky-100">
            <IconClockHour4 className="size-4 shrink-0" aria-hidden />
            {t('finalDeadline', { when: when(booking.finalDecisionDeadline!) })}
          </p>
        )}
        {suspended && (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800 ring-1 ring-amber-100">
            {t('suspended')}
          </p>
        )}
      </header>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h2 className="font-semibold text-slate-900">{t('request')}</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <Fact label={t('traveler')} value={booking.travelerName ? <bdi>{booking.travelerName}</bdi> : t('notGiven')} />
              <Fact
                label={t('phone')}
                value={
                  <a
                    href={`tel:${booking.contactPhone}`}
                    dir="ltr"
                    className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <IconPhone className="size-4" aria-hidden />
                    {booking.contactPhone}
                  </a>
                }
              />
              <Fact label={t('party')} value={tBooking('orders.travelers', { count: booking.travelerCount })} />
              {booking.tour.departureDate && (
                <Fact
                  label={t('departure')}
                  value={format.dateTime(new Date(booking.tour.departureDate), 'full')}
                />
              )}
              {booking.variantLabel && <Fact label={t('hotel')} value={<bdi>{booking.variantLabel}</bdi>} />}
              <Fact label={t('path')} value={tBooking(`path.${booking.path}`)} />
              <Fact
                label={t('seats')}
                value={
                  booking.remainingSeats == null
                    ? t('seatsUnknown')
                    : t('seatsRemaining', { remaining: format.number(booking.remainingSeats) })
                }
              />
            </dl>
            <h3 className="mt-4 text-[13px] font-semibold text-slate-700">{t('note')}</h3>
            <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-start text-sm leading-7 text-slate-700">
              {booking.travelerNote ?? t('noNote')}
            </p>
          </div>

          <PaymentStatus booking={booking} when={when} />

          {booking.amountMinor != null && !booking.paidAt && (
            <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
              <h2 className="font-semibold text-slate-900">{t('quote')}</h2>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {format.number(booking.amountMinor, 'integer')}{' '}
                <span className="text-sm font-medium text-slate-500">
                  {currencyName(booking.currencyCode ?? 'IRT')}
                </span>
              </p>
              <PriceConversion pricing={booking} className="mt-1" />
              {booking.paymentDeadline && (
                <p className="mt-1 text-[13px] text-slate-600">
                  {t('deadline', { when: when(booking.paymentDeadline) })}
                </p>
              )}
              <p className="mt-1 text-[12px] text-slate-500">
                {t('held', { count: booking.heldSeats })}
              </p>
            </div>
          )}

          {(booking.status === 'declined' || booking.refundReason === 'agency_declined') &&
            booking.declineReason && (
            <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
              <h2 className="font-semibold text-slate-900">{t('declined')}</h2>
              <p className="mt-2 text-sm text-slate-700">{tBooking(`declineReasons.${booking.declineReason}`)}</p>
              {booking.declineNote && (
                <p dir="auto" className="mt-1 whitespace-pre-wrap text-start text-sm text-slate-600">
                  {booking.declineNote}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
          <h2 className="font-semibold text-slate-900">{t('history')}</h2>
          <ol className="mt-3 flex flex-col gap-2 text-[13px] text-slate-700">
            {booking.transitions.map((transition, index) => (
              <li key={index} className="flex flex-wrap justify-between gap-x-3">
                <span>
                  {t(`transitions.${transition.kind === 'refund_requested' && !transition.actor ? 'refund_timeout' : transition.kind}`, {
                    actor: transition.actor ? isolate(transition.actor) : '',
                    reason: transition.reason ? tBooking(`declineReasons.${transition.reason}`) : '',
                  })}
                </span>
                <time dateTime={transition.at} className="text-[12px] text-slate-500">
                  {when(transition.at)}
                </time>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {modal === 'confirm' && (
        <ConfirmModal
          booking={booking}
          onClose={() => setModal(null)}
          onDone={(next) => {
            onChanged(next);
            setModal(null);
          }}
        />
      )}
      {modal === 'finalize' && (
        <FinalizeModal
          booking={booking}
          onClose={() => setModal(null)}
          onDone={(next) => {
            onChanged(next);
            setModal(null);
          }}
        />
      )}
      {(modal === 'decline' || modal === 'finalDecline') && (
        <DeclineModal
          booking={booking}
          final={modal === 'finalDecline'}
          onClose={() => setModal(null)}
          onDone={(next) => {
            onChanged(next);
            setModal(null);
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

function ModalShell({
  title,
  onClose,
  onSubmit,
  busy,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  busy: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const tCommon = useTranslations('common');
  return (
    <Modal isOpen onClose={onClose} className="lg:min-w-[480px]">
      <form onSubmit={onSubmit} noValidate className="flex max-h-[85vh] flex-col bg-white">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon('close')}
            className="flex size-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-canvas hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconX className="size-5" aria-hidden />
          </button>
        </header>
        <fieldset disabled={busy} className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          {children}
        </fieldset>
        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">{footer}</footer>
      </form>
    </Modal>
  );
}

/**
 * The agency's quote: the final toman total and how long the traveler has to
 * pay. Prefilled from the per-person price when the tour states one; the
 * agency always decides the figure.
 */
function ConfirmModal({
  booking,
  onClose,
  onDone,
}: {
  booking: AgencyBookingDetail;
  onClose: () => void;
  onDone: (next: AgencyBookingDetail) => void;
}) {
  const t = useTranslations('dashboard.bookings.confirmModal');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const { listedPrice } = booking;
  const listedText = listedPrice
    ? priceText(listedPrice, {
        amount: (value) => format.number(value, 'integer'),
        currency: currencyName,
      })
    : null;
  const convertedFrom =
    listedPrice &&
    (listedPrice.currency !== 'IRT' || listedPrice.addOnAmount != null)
      ? listedText
      : null;
  const range = {
    min: format.number(BOOKING_DEADLINE_HOURS.min),
    max: format.number(BOOKING_DEADLINE_HOURS.max),
  };
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const { submit, isLoading } = useConfirmBooking(booking.reference);
  const [amount, setAmount] = useState<number | null>(booking.suggestedAmountMinor);
  const [hours, setHours] = useState<number>(BOOKING_DEADLINE_HOURS.default);
  const [errors, setErrors] = useState<{ amount?: string; hours?: string; form?: string }>({});

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = {
      amount:
        amount == null || amount < 1 || amount > BOOKING_AMOUNT_MAX
          ? t('amountRequired')
          : undefined,
      hours:
        !Number.isInteger(hours) ||
        hours < BOOKING_DEADLINE_HOURS.min ||
        hours > BOOKING_DEADLINE_HOURS.max
          ? t('hoursRange', range)
          : undefined,
    };
    setErrors(next);
    if (next.amount || next.hours) return;

    try {
      const result = await submit({ amountMinor: amount!, paymentDeadlineHours: hours });
      toast.success(t('done'));
      onDone(result);
    } catch (cause) {
      setErrors({ form: errorMessage(cause, t('error')) });
    }
  };

  return (
    <ModalShell
      title={t('title')}
      onClose={onClose}
      onSubmit={onSubmit}
      busy={isLoading}
      footer={
        <>
          {errors.form && (
            <p role="alert" className="text-sm text-red-600">
              {errors.form}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              {isLoading ? t('submitting') : t('submit')}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('cancel')}
            </Button>
          </div>
        </>
      }
    >
      <p className="text-[12px] leading-5 text-slate-500">{t('hint')}</p>
      <CurrencyInput
        label={t('amount')}
        packageId={`${id}-amount`}
        value={amount}
        onValueChange={(next) => {
          setAmount(next);
          setErrors((current) => ({ ...current, amount: undefined }));
        }}
        error={errors.amount}
        autoFocus
      />
      {booking.suggestedAmountMinor != null ? (
        <p className="-mt-2 text-[12px] text-slate-500">
          {/* A foreign or mixed-currency price was converted at today's rate. */}
          {convertedFrom
            ? t('prefilledConverted', { price: convertedFrom })
            : t('prefilled')}
        </p>
      ) : (
        // No prefill (a room or unknown basis): still say what the option
        // listed, so a mixed price isn't converted from memory.
        listedText && (
          <p className="-mt-2 text-[12px] text-slate-500">
            {t('listed', { price: listedText })}
          </p>
        )
      )}
      <CurrencyInput
        label={t('hours')}
        packageId={`${id}-hours`}
        value={hours}
        onValueChange={(next) => {
          setHours(next ?? 0);
          setErrors((current) => ({ ...current, hours: undefined }));
        }}
        error={errors.hours}
      />
      <p className="-mt-2 text-[12px] text-slate-500">
        {t('hoursHint', range)}
      </p>
      {booking.remainingSeats != null && (
        <p className="text-[12px] text-slate-600">
          {t('seats', { count: booking.travelerCount })}
        </p>
      )}
    </ModalShell>
  );
}

function DeclineModal({
  booking,
  final,
  onClose,
  onDone,
}: {
  booking: AgencyBookingDetail;
  /** After payment: the decline refunds the traveler in full. */
  final: boolean;
  onClose: () => void;
  onDone: (next: AgencyBookingDetail) => void;
}) {
  const t = useTranslations('dashboard.bookings.declineModal');
  const tBooking = useTranslations('booking');
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const quoteDecline = useDeclineBooking(booking.reference);
  const finalDecline = useFinalDeclineBooking(booking.reference);
  const { submit, isLoading } = final ? finalDecline : quoteDecline;
  const [reason, setReason] = useState<TourOrderDeclineReason | null>(null);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ reason?: string; note?: string; form?: string }>({});

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = {
      reason: reason ? undefined : t('reasonRequired'),
      note:
        note.trim().length > BOOKING_DECLINE_NOTE_MAX
          ? t('noteTooLong', { max: BOOKING_DECLINE_NOTE_MAX })
          : undefined,
    };
    setErrors(next);
    if (next.reason || next.note) return;

    try {
      const result = await submit({ reason: reason!, note: note.trim() || undefined });
      toast.success(t('done'));
      onDone(result);
    } catch (cause) {
      setErrors({ form: errorMessage(cause, t('error')) });
    }
  };

  return (
    <ModalShell
      title={t('title')}
      onClose={onClose}
      onSubmit={onSubmit}
      busy={isLoading}
      footer={
        <>
          {errors.form && (
            <p role="alert" className="text-sm text-red-600">
              {errors.form}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              {isLoading ? t('submitting') : t('submit')}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('cancel')}
            </Button>
          </div>
        </>
      }
    >
      <p className="text-[12px] leading-5 text-slate-500">{final ? t('finalHint') : t('hint')}</p>
      <div role="radiogroup" aria-labelledby={`${id}-reason`} aria-invalid={!!errors.reason}>
        <p id={`${id}-reason`} className="mb-2 font-medium text-slate-700">
          {t('reason')}
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {BOOKING_DECLINE_REASONS.map((value) => (
            <label
              key={value}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                reason === value
                  ? 'border-primary bg-primary-50 text-primary-700'
                  : 'border-line text-slate-700 hover:bg-canvas',
              )}
            >
              <input
                type="radio"
                name={`${id}-reason`}
                checked={reason === value}
                onChange={() => {
                  setReason(value);
                  setErrors((current) => ({ ...current, reason: undefined }));
                }}
                className="accent-primary"
                autoFocus={value === BOOKING_DECLINE_REASONS[0]}
              />
              {tBooking(`declineReasons.${value}`)}
            </label>
          ))}
        </div>
        {errors.reason && (
          <p role="alert" className="mt-1 text-sm text-red-600">
            {errors.reason}
          </p>
        )}
      </div>
      <Input
        textarea
        rows={3}
        label={t('note')}
        packageId={`${id}-note`}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={t('notePlaceholder')}
        dir="auto"
        error={errors.note}
      />
    </ModalShell>
  );
}

/** Where the money stands: awaiting, paid, expired, refund pending or refunded. */
function PaymentStatus({
  booking,
  when,
}: {
  booking: AgencyBookingDetail;
  when: (iso: string) => string;
}) {
  const t = useTranslations('dashboard.bookings.payment');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const money = (amount: number) =>
    `${format.number(amount, 'integer')} ${currencyName(booking.currencyCode ?? 'IRT')}`;

  const state = (() => {
    if (booking.status === 'refunded') return 'refunded';
    if (booking.status === 'refund_pending') return 'refund_pending';
    if (booking.paidAt) return 'paid';
    if (booking.status === 'expired' && booking.payablePublicId) return 'expired';
    if (booking.payableStatus === 'open') return 'awaiting';
    return null;
  })();
  if (!state) return null;
  const payoutDue = booking.status === 'paid' && !!booking.finalConfirmedAt && !booking.paidOutAt;

  return (
    <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <h2 className="font-semibold text-slate-900">{t('title')}</h2>
      <p className="mt-2 text-sm font-semibold text-slate-800">{t(`state.${state}`)}</p>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        {booking.amountMinor != null && (
          <Fact
            label={booking.paidAt ? t('paidAmount') : t('dueAmount')}
            value={money(booking.amountMinor)}
          />
        )}
        {booking.commission?.amountMinor != null && booking.commissionBasisPoints != null && (
          <Fact
            label={t('partnerCommission')}
            value={t('partnerCommissionValue', {
              amount: money(booking.commission.amountMinor),
              rate: format.number(booking.commissionBasisPoints / 10_000, {
                style: 'percent',
                maximumFractionDigits: 2,
              }),
            })}
          />
        )}
        {state === 'awaiting' && booking.paymentDeadline && (
          <Fact label={t('dueBy')} value={when(booking.paymentDeadline)} />
        )}
        {booking.paidAt && <Fact label={t('paidAt')} value={when(booking.paidAt)} />}
        {booking.finalConfirmedAt && (
          <Fact label={t('finalConfirmedAt')} value={when(booking.finalConfirmedAt)} />
        )}
        {booking.refundRequestedAt && (
          <Fact
            label={t('refundRequested')}
            value={`${when(booking.refundRequestedAt)} · ${t(`refundReason.${booking.refundReason ?? 'agency_declined'}`)}`}
          />
        )}
        {booking.refundedAt && <Fact label={t('refundedAt')} value={when(booking.refundedAt)} />}
      </dl>
      {(payoutDue || booking.paidOutAt) && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm font-semibold text-slate-800">
            {t(booking.paidOutAt ? 'paidOut' : 'payoutDue')}
          </p>
          {booking.paidOutAt && (
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              {booking.payoutAmountMinor != null && (
                <Fact label={t('payoutAmount')} value={money(booking.payoutAmountMinor)} />
              )}
              <Fact label={t('paidOutAt')} value={when(booking.paidOutAt)} />
              {booking.payoutTransferReference && (
                <Fact
                  label={t('payoutReference')}
                  value={<bdi className="break-all font-mono">{booking.payoutTransferReference}</bdi>}
                />
              )}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

/** Confirm a paid immediate booking at the price the traveler paid. */
function FinalizeModal({
  booking,
  onClose,
  onDone,
}: {
  booking: AgencyBookingDetail;
  onClose: () => void;
  onDone: (next: AgencyBookingDetail) => void;
}) {
  const t = useTranslations('dashboard.bookings.finalizeModal');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const errorMessage = useApiErrorMessage();
  const { submit, isLoading } = useFinalizeBooking(booking.reference);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      const result = await submit({});
      toast.success(t('done'));
      onDone(result);
    } catch (cause) {
      setError(errorMessage(cause, t('error')));
    }
  };

  return (
    <ModalShell
      title={t('title')}
      onClose={onClose}
      onSubmit={onSubmit}
      busy={isLoading}
      footer={
        <>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              {isLoading ? t('submitting') : t('submit')}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('cancel')}
            </Button>
          </div>
        </>
      }
    >
      <p className="text-sm leading-6 text-slate-700">
        {t('body', {
          amount: format.number(booking.amountMinor ?? 0, 'integer'),
          currency: currencyName(booking.currencyCode ?? 'IRT'),
          count: booking.travelerCount,
        })}
      </p>
    </ModalShell>
  );
}
