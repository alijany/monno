'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import type { ApiError } from '@/libs/api/api.types.error';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, Modal } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { DialogTitle } from '@headlessui/react';
import { IconRefresh, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { toast } from 'react-toastify';
import { usePayoutQueue, useRecordPayout } from './payouts.api';
import {
  PAYOUT_FILTERS,
  PAYOUT_PAGE_SIZE,
  PAYOUT_TRANSFER_REFERENCE_MAX,
  type PayoutFilter,
  type PayoutQueueItem,
} from './payouts.types';

export default function PayoutsPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.payouts.roles}>
      <DashboardLayout>
        <PayoutQueue />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

function PayoutQueue() {
  const t = useTranslations('dashboard.payouts');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const [filter, setFilter] = useState<PayoutFilter>('due');
  const [page, setPage] = useState(1);
  const [recording, setRecording] = useState<PayoutQueueItem | null>(null);
  const { data, error, isLoading, refresh } = usePayoutQueue(filter, page);

  return (
    <div className="flex grow flex-col gap-4 overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
          <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
        </div>
        <Button variant="outline" onClick={refresh} className="min-h-11 gap-1.5">
          <IconRefresh className="size-4" aria-hidden />
          {t('refresh')}
        </Button>
      </header>

      <div role="group" aria-label={t('title')} className="flex flex-wrap gap-2 rounded-2xl border border-line bg-white p-2">
        {PAYOUT_FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => {
              setFilter(item);
              setPage(1);
            }}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              filter === item ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-canvas',
            )}
          >
            {t(`filters.${item}`)}
            {data && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                {format.number(data.counts[item])}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="grow overflow-auto">
        <DataView
          variant="inline"
          data={data}
          error={error}
          isLoading={isLoading}
          isEmpty={(loaded) => !loaded?.items.length}
          className="rounded-2xl border border-line bg-white"
          emptyMessage={t(`empty.${filter}`)}
          errorTitle={t('errorTitle')}
          errorMessage={t('errorMessage')}
          retryText={tCommon('retry')}
          onRetry={refresh}
        >
          <ul className="divide-y divide-line">
            {data?.items.map((item) => (
              <PayoutRow key={item.reference} item={item} onRecord={setRecording} />
            ))}
          </ul>
        </DataView>
        {data && (page > 1 || data.total > PAYOUT_PAGE_SIZE) && (
          <Pagination
            className="mt-4"
            itemPerPage={PAYOUT_PAGE_SIZE}
            page={page}
            totalCount={data.total}
            onNavigate={(next) => {
              setPage(next);
              return '#';
            }}
          />
        )}
      </div>

      {recording && (
        <RecordPayoutModal
          key={recording.reference}
          item={recording}
          onClose={() => setRecording(null)}
          onDone={() => {
            setRecording(null);
            if (page > 1 && data?.items.length === 1) setPage(page - 1);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function useMoney(currencyCode: string) {
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  return (amount: number) => `${format.number(amount, 'integer')} ${currencyName(currencyCode)}`;
}

function PayoutRow({
  item,
  onRecord,
}: {
  item: PayoutQueueItem;
  onRecord: (item: PayoutQueueItem) => void;
}) {
  const t = useTranslations('dashboard.payouts');
  const format = useFormatter();
  const money = useMoney(item.currencyCode);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <li className="p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-slate-900">
            <bdi>{item.tour.title ?? t('tourUnknown')}</bdi>
          </h2>
          <p className="mt-1 flex flex-wrap items-baseline gap-2 text-xs text-slate-600">
            <bdi className="font-mono">{item.reference}</bdi>
            <span aria-hidden>·</span>
            <bdi>{item.agencyName}</bdi>
          </p>
        </div>
        {item.status === 'due' && (
          <Button onClick={() => onRecord(item)} className="min-h-11">{t('record')}</Button>
        )}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm xl:grid-cols-4">
        {item.amountMinor != null && <Fact label={t('paidAmount')}>{money(item.amountMinor)}</Fact>}
        {item.paidAt && <Fact label={t('paidAt')}>{when(item.paidAt)}</Fact>}
        {item.finalConfirmedAt && <Fact label={t('confirmedAt')}>{when(item.finalConfirmedAt)}</Fact>}
        {item.partnerName && <Fact label={t('partner')}><bdi>{item.partnerName}</bdi></Fact>}
        {item.commissionBasisPoints != null && (
          <Fact label={t('commission')}>
            {format.number(item.commissionBasisPoints / 10_000, {
              style: 'percent',
              maximumFractionDigits: 2,
            })}
          </Fact>
        )}
        {item.commission?.amountMinor != null && (
          <Fact label={t('commissionAmount')}>
            {money(item.commission.amountMinor)}
          </Fact>
        )}
        {item.payoutAmountMinor != null && <Fact label={t('payoutAmount')}>{money(item.payoutAmountMinor)}</Fact>}
        {item.paidOutAt && <Fact label={t('paidOutAt')}>{when(item.paidOutAt)}</Fact>}
        {item.payoutTransferReference && (
          <Fact label={t('transferReference')}><bdi className="font-mono">{item.payoutTransferReference}</bdi></Fact>
        )}
        {item.paidOutBy && <Fact label={t('paidOutBy')}><bdi>{item.paidOutBy}</bdi></Fact>}
      </dl>
    </li>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-600">{label}</dt>
      <dd className="mt-0.5 break-words text-slate-900">{children}</dd>
    </div>
  );
}

type PayoutErrors = Partial<Record<'amountMinor' | 'transferReference' | 'form', string>>;

function RecordPayoutModal({
  item,
  onClose,
  onDone,
}: {
  item: PayoutQueueItem;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('dashboard.payouts.modal');
  const tCommon = useTranslations('common');
  const errorMessage = useApiErrorMessage();
  const money = useMoney(item.currencyCode);
  const id = useId();
  const { submit, isLoading } = useRecordPayout(item.reference);
  const [amount, setAmount] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [errors, setErrors] = useState<PayoutErrors>({});

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isLoading) return;
    const reference = transferReference.trim();
    const amountMinor = amount.trim();
    const nextErrors: PayoutErrors = {};
    if (!/^[0-9۰-۹٠-٩]+$/.test(amountMinor) || /^[0۰٠]+$/.test(amountMinor)) {
      nextErrors.amountMinor = t('positiveWholeAmount');
    }
    if (!reference) nextErrors.transferReference = t('referenceRequired');
    if (reference.length > PAYOUT_TRANSFER_REFERENCE_MAX) {
      nextErrors.transferReference = t('referenceTooLong', { max: PAYOUT_TRANSFER_REFERENCE_MAX });
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    try {
      await submit({ amountMinor, transferReference: reference });
      toast.success(t('done'));
      onDone();
    } catch (cause) {
      const apiError = cause as ApiError;
      const issues = apiError?.issues ?? [];
      const amountIssue = issues.find(({ field }) => field === 'amountMinor');
      const referenceIssue = issues.find(({ field }) => field === 'transferReference');
      setErrors({
        amountMinor: amountIssue
          ? t(amountIssue.rules.includes('max') ? 'amountExceedsPayment' : 'positiveWholeAmount')
          : undefined,
        transferReference: referenceIssue ? errorMessage({ ...apiError, issues: [referenceIssue] }) : undefined,
        form: amountIssue || referenceIssue ? undefined : errorMessage(cause, t('error')),
      });
    }
  };

  const close = () => {
    if (!isLoading) onClose();
  };

  return (
    <Modal isOpen onClose={close} className="lg:min-w-[480px]">
      <form onSubmit={onSubmit} noValidate className="flex max-h-[85vh] flex-col bg-white">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <DialogTitle as="h2" className="text-[15px] font-bold text-slate-900">
            {t('title')}
          </DialogTitle>
          <button
            type="button"
            onClick={close}
            disabled={isLoading}
            aria-label={tCommon('close')}
            className="flex size-11 items-center justify-center rounded-lg text-slate-500 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconX className="size-5" aria-hidden />
          </button>
        </header>
        <fieldset disabled={isLoading} className="grid min-w-0 gap-4 overflow-y-auto px-5 py-4">
          <p className="text-sm leading-6 text-slate-700">
            {t.rich('body', { reference: item.reference, code: (chunks) => <bdi className="font-mono">{chunks}</bdi> })}
          </p>
          {item.amountMinor != null && (
            <p className="text-sm font-semibold text-slate-900">{t('paidAmount', { amount: money(item.amountMinor) })}</p>
          )}
          <Input
            label={t('amount')}
            packageId={`${id}-amount`}
            value={amount}
            inputMode="numeric"
            dir="ltr"
            autoFocus
            onChange={(event) => {
              setAmount(event.target.value);
              setErrors((previous) => ({ ...previous, amountMinor: undefined, form: undefined }));
            }}
            error={errors.amountMinor}
            aria-invalid={Boolean(errors.amountMinor)}
          />
          <Input
            label={t('transferReference')}
            packageId={`${id}-transfer`}
            value={transferReference}
            dir="auto"
            onChange={(event) => {
              setTransferReference(event.target.value);
              setErrors((previous) => ({ ...previous, transferReference: undefined, form: undefined }));
            }}
            error={errors.transferReference}
            aria-invalid={Boolean(errors.transferReference)}
          />
        </fieldset>
        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">
          {errors.form && <p role="alert" className="text-sm text-red-600">{errors.form}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading} className="min-h-11">
              {isLoading ? t('submitting') : t('submit')}
            </Button>
            <Button type="button" disabled={isLoading} variant="outline" onClick={close} className="min-h-11">
              {t('cancel')}
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
