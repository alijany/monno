'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, Modal } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { IconPhone, IconReceiptRefund, IconRefresh, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { FormEvent, useId, useState } from 'react';
import { toast } from 'react-toastify';
import { useRecordRefund, useRefundQueue } from './refunds.api';
import {
  REFUND_QUEUE_FILTERS,
  REFUND_QUEUE_PAGE_SIZE,
  REFUND_TRANSFER_REFERENCE_MAX,
  RefundQueueFilter,
  RefundQueueItem,
} from './refunds.types';

/**
 * Manual refunds (brief 034). A paid booking the agency declined or did not
 * confirm in time lands here for its full amount. Support calls the traveler
 * for the destination account, transfers the money outside Veravoy, and
 * records the bank's transfer reference; only then does the traveler see
 * "Refunded". Opens on the pending queue because transferring is the job.
 */
export default function RefundsPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.refunds.roles}>
      <DashboardLayout>
        <RefundQueue />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

/** Inside the guard, so nothing is requested for a reader it turns away. */
function RefundQueue() {
  const t = useTranslations('dashboard.refunds');
  const format = useFormatter();
  const [filter, setFilter] = useState<RefundQueueFilter>('refund_pending');
  const [page, setPage] = useState(1);
  const [recording, setRecording] = useState<RefundQueueItem | null>(null);
  const { data, error, isLoading, refresh } = useRefundQueue(filter, page);

  return (
    <>
      <div className="flex grow flex-col gap-4 overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-4 lg:p-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
          </div>
          <Button variant="outline" size="sm" onClick={refresh} className="gap-1.5">
            <IconRefresh className="size-4" aria-hidden />
            {t('refresh')}
          </Button>
        </header>

        <div
          role="group"
          aria-label={t('title')}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2"
        >
          {REFUND_QUEUE_FILTERS.map((item) => {
            const selected = filter === item;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setFilter(item);
                  setPage(1);
                }}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                  selected ? 'bg-primary text-primary-ink' : 'text-slate-600 hover:bg-canvas',
                )}
              >
                {t(`filters.${item}`)}
                {data && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px]',
                      selected ? 'bg-white/60' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {format.number(data.counts[item])}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grow overflow-auto">
          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            isEmpty={(loaded) => !loaded?.items.length}
            errorTitle={t('errorTitle')}
            emptyMessage={t(`empty.${filter}`)}
            onRetry={refresh}
          >
            {data?.items && (
              <ul className="flex flex-col gap-3">
                {data.items.map((item) => (
                  <RefundRow key={item.reference} item={item} onRecord={setRecording} />
                ))}
              </ul>
            )}
            {data && data.total > REFUND_QUEUE_PAGE_SIZE && (
              <Pagination
                className="mt-4"
                itemPerPage={REFUND_QUEUE_PAGE_SIZE}
                page={page}
                totalCount={data.total}
                onNavigate={(next) => {
                  setPage(next);
                  return '#';
                }}
              />
            )}
          </DataView>
        </div>
      </div>

      {recording && (
        <RecordRefundModal
          key={recording.reference}
          item={recording}
          onClose={() => setRecording(null)}
          onDone={() => {
            setRecording(null);
            refresh();
          }}
        />
      )}
    </>
  );
}

function useMoney() {
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  return (amount: number, currency: string) =>
    `${format.number(amount, 'integer')} ${currencyName(currency)}`;
}

function RefundRow({
  item,
  onRecord,
}: {
  item: RefundQueueItem;
  onRecord: (item: RefundQueueItem) => void;
}) {
  const t = useTranslations('dashboard.refunds');
  const tBooking = useTranslations('booking');
  const format = useFormatter();
  const money = useMoney();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const pending = item.status === 'refund_pending';

  return (
    <li className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xl font-black tracking-tight text-slate-900">
            {money(item.amountMinor, item.currencyCode)}
          </p>
          <p className="mt-0.5 text-[12px] text-slate-500">
            <span dir="ltr" className="font-mono font-semibold text-slate-700">
              {item.reference}
            </span>
            {' · '}
            <bdi>{item.tour.title ?? t('tourUnknown')}</bdi>
          </p>
        </div>
        {pending && (
          <Button onClick={() => onRecord(item)} className="gap-1.5">
            <IconReceiptRefund className="size-4" aria-hidden />
            {t('record')}
          </Button>
        )}
      </div>

      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <Fact
          label={t('traveler')}
          value={
            <span className="flex flex-col">
              {item.travelerName && <bdi>{item.travelerName}</bdi>}
              <a
                href={`tel:${item.contactPhone}`}
                dir="ltr"
                className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <IconPhone className="size-4" aria-hidden />
                {item.contactPhone}
              </a>
            </span>
          }
        />
        <Fact label={t('agency')} value={<bdi>{item.agencyName}</bdi>} />
        <Fact
          label={t('reason')}
          value={
            <>
              {t(`reasons.${item.refundReason ?? 'agency_declined'}`)}
              {item.declineReason && (
                <span className="block text-[12px] text-slate-500">
                  {tBooking(`declineReasons.${item.declineReason}`)}
                </span>
              )}
            </>
          }
        />
        {item.paidAt && <Fact label={t('paidAt')} value={when(item.paidAt)} />}
        {item.refundRequestedAt && (
          <Fact label={t('requestedAt')} value={when(item.refundRequestedAt)} />
        )}
        {item.settlementId && (
          <Fact
            label={t('settlement')}
            value={
              <span dir="ltr" className="break-all font-mono text-[12px]">
                {item.settlementId}
              </span>
            }
          />
        )}
        {item.refundedAt && <Fact label={t('refundedAt')} value={when(item.refundedAt)} />}
        {item.refundTransferReference && (
          <Fact
            label={t('transferReference')}
            value={
              <span dir="ltr" className="font-mono font-semibold">
                {item.refundTransferReference}
              </span>
            }
          />
        )}
        {item.refundedBy && <Fact label={t('refundedBy')} value={<bdi>{item.refundedBy}</bdi>} />}
      </dl>
      {item.declineNote && (
        <p dir="auto" className="mt-3 whitespace-pre-wrap border-t border-line pt-3 text-start text-[13px] text-slate-600">
          {item.declineNote}
        </p>
      )}
    </li>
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

/**
 * Record the transfer for one refund. The amount is shown, not entered: a v1
 * refund is always the full paid amount.
 */
function RecordRefundModal({
  item,
  onClose,
  onDone,
}: {
  item: RefundQueueItem;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('dashboard.refunds.modal');
  const tCommon = useTranslations('common');
  const errorMessage = useApiErrorMessage();
  const money = useMoney();
  const id = useId();
  const { submit, isLoading } = useRecordRefund(item.reference);
  const [transferReference, setTransferReference] = useState('');
  const [errors, setErrors] = useState<{ field?: string; form?: string }>({});

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const value = transferReference.trim();
    const field = !value
      ? t('required')
      : value.length > REFUND_TRANSFER_REFERENCE_MAX
        ? t('tooLong', { max: REFUND_TRANSFER_REFERENCE_MAX })
        : undefined;
    setErrors({ field });
    if (field) return;

    try {
      await submit({ transferReference: value });
      toast.success(t('done'));
      onDone();
    } catch (cause) {
      setErrors({ form: errorMessage(cause, t('error')) });
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="lg:min-w-[480px]">
      <form onSubmit={onSubmit} noValidate className="flex max-h-[85vh] flex-col bg-white">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon('close')}
            className="flex size-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-canvas hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconX className="size-5" aria-hidden />
          </button>
        </header>
        <fieldset disabled={isLoading} className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          <p className="text-sm leading-6 text-slate-700">
            {t.rich('body', {
              amount: money(item.amountMinor, item.currencyCode),
              reference: item.reference,
              b: (chunks) => <b className="text-slate-900">{chunks}</b>,
              code: (chunks) => (
                <span dir="ltr" className="font-mono font-semibold">
                  {chunks}
                </span>
              ),
            })}
          </p>
          <Input
            label={t('label')}
            packageId={`${id}-transfer`}
            value={transferReference}
            onChange={(event) => {
              setTransferReference(event.target.value);
              setErrors({});
            }}
            dir="ltr"
            autoFocus
            error={errors.field}
          />
          <p className="-mt-2 text-[12px] text-slate-500">{t('hint')}</p>
        </fieldset>
        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">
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
        </footer>
      </form>
    </Modal>
  );
}
