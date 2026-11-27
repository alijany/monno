'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconEyeOff,
  IconUsersGroup,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  useClosePartnerOffer,
  usePartnerOffer,
  usePutPartnerOffer,
} from './my-tours.api';
import { useMyTourFormat } from './my-tours.format';
import {
  MyTour,
  PARTNER_OFFER_CURRENCY,
  partnerOfferVisible,
} from './my-tours.types';

const POLICY_ROWS = ['month', 'days21', 'hours72', 'late'] as const;

/** Persian and Arabic-Indic digits and decimal separators, read as ASCII. */
function normalizeNumber(value: string): string {
  return value
    .trim()
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[٫,]/g, '.');
}

/**
 * A percentage with at most two decimals, as basis points, or null. 8.5 → 850.
 * Rounded after scaling so 8.55 does not become 854.99999.
 */
export function percentToBasisPoints(value: string): number | null {
  const text = normalizeNumber(value);
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null;
  const basisPoints = Math.round(Number(text) * 100);
  return basisPoints >= 1 && basisPoints <= 10000 ? basisPoints : null;
}

function useRate() {
  const format = useFormatter();
  return (basisPoints: number) =>
    format.number(basisPoints / 10000, {
      style: 'percent',
      maximumFractionDigits: 2,
    });
}

/**
 * The offer's state on the card (E10-2): a badge while open, a plain line once
 * closed, and — when an open offer has dropped out of the public listing —
 * why partners cannot see it, using the listing's own reason.
 */
export function PartnerOfferSummary({ tour }: { tour: MyTour }) {
  const t = useTranslations('partnerOffer.card');
  const fmt = useMyTourFormat();
  const rate = useRate();
  const offer = tour.partnerOffer;
  if (!offer) return null;

  if (offer.status === 'closed') {
    return <p className="text-xs text-slate-500">{t('closed')}</p>;
  }

  const visible = partnerOfferVisible(tour);
  const reason = tour.listingBlocker
    ? fmt.blockerLabel(tour.listingBlocker)
    : !tour.listedPublicly
      ? t('reasons.agencyInactive')
      : tour.priceAmount == null
        ? t('reasons.priceMissing')
        : tour.priceCurrency !== PARTNER_OFFER_CURRENCY
          ? t('reasons.currency')
          : undefined;

  return (
    <div className="flex flex-col items-start gap-1.5">
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
          visible
            ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
            : 'bg-slate-50 text-slate-600 ring-slate-200',
        )}
      >
        <IconUsersGroup className="size-3.5" aria-hidden />
        {t('openBadge', { rate: rate(offer.commissionBasisPoints) })}
      </span>
      {!visible && reason && (
        <p className="inline-flex items-start gap-1.5 text-xs leading-5 text-amber-700">
          <IconEyeOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{t('notVisible', { reason })}</span>
        </p>
      )}
    </div>
  );
}

/**
 * Open, re-rate or close a tour's partner offer. The earnings preview is the
 * server's, asked at the rate being typed, so the panel and the partner side
 * floor amounts the same way. Opening (from missing or closed) is the act that
 * accepts the cancellation policy, so only then is the checkbox asked.
 */
export function PartnerOfferModal({
  tour,
  onClose,
  onChanged,
}: {
  tour: MyTour;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('partnerOffer.modal');
  const tPolicy = useTranslations('partnerOffer.policy.standard_package_v1');
  const fmt = useMyTourFormat();
  const rate = useRate();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();

  const initial = tour.partnerOffer?.commissionBasisPoints;
  const [rateText, setRateText] = useState(
    initial ? format.number(initial / 100, { maximumFractionDigits: 2, useGrouping: false }) : '',
  );
  const [accepted, setAccepted] = useState(false);
  const [rateError, setRateError] = useState<string | undefined>();
  const [acceptError, setAcceptError] = useState<string | undefined>();

  const typed = percentToBasisPoints(rateText);
  const [settled, setSettled] = useState<number | null>(typed);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(typed), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const { data: state } = usePartnerOffer(tour.id, settled ?? undefined);
  const put = usePutPartnerOffer(tour.id);
  const close = useClosePartnerOffer(tour.id);
  const busy = put.isLoading || close.isLoading;

  const offer = state?.offer ?? null;
  const isOpen = offer?.status === 'open';
  const eligible = state?.eligibility.eligible ?? true;
  const ineligibleReason = state?.eligibility.reason;
  const preview = state?.preview && state.preview.basisPoints === settled ? state.preview : null;

  const submit = async () => {
    if (typed == null) {
      setRateError(t('rateInvalid'));
      return;
    }
    if (!isOpen && !accepted) {
      setAcceptError(t('acceptRequired'));
      return;
    }
    setRateError(undefined);
    setAcceptError(undefined);
    try {
      await put.submit({
        commissionBasisPoints: typed,
        acceptPolicy: isOpen ? undefined : true,
      });
      toast.success(isOpen ? t('toast.saved') : t('toast.opened'));
      onChanged();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, t('errors.save')));
    }
  };

  const closeOffer = async () => {
    try {
      await close.submit({});
      toast.success(t('toast.closed'));
      onChanged();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, t('errors.save')));
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="flex flex-col lg:min-w-[600px]">
      <div className="flex items-start justify-between gap-3 border-b border-line p-4 lg:p-5">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t('title')}</h2>
          <p className="mt-0.5 truncate text-[13px] text-slate-500">
            <bdi>{fmt.headline(tour)}</bdi>
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={onClose}
          aria-label={t('closeLabel')}
          className="size-11 shrink-0 !p-0"
        >
          <IconX className="size-5" aria-hidden />
        </Button>
      </div>

      <div className="flex min-h-0 flex-col gap-5 overflow-auto p-4 lg:p-5">
        <p className="text-sm leading-6 text-slate-600">{t('intro')}</p>

        {offer && (
          <p className="text-[13px] font-medium text-slate-700">
            {isOpen
              ? t('statusOpen', { rate: rate(offer.commissionBasisPoints) })
              : t('statusClosed')}
          </p>
        )}

        {isOpen && state && !state.listedToPartners && (
          <Notice>{t('hiddenNote')}</Notice>
        )}
        {!eligible && ineligibleReason && (
          <Notice>{t(`ineligible.${ineligibleReason}`)}</Notice>
        )}

        <div>
          <Input
            label={t('rateLabel')}
            packageId="partner-offer-rate"
            value={rateText}
            onChange={(event) => {
              setRateText(event.target.value);
              setRateError(undefined);
            }}
            inputMode="decimal"
            dir="ltr"
            className="text-start"
            placeholder={t('ratePlaceholder')}
            error={rateError}
            disabled={busy}
            aria-describedby="partner-offer-rate-hint"
          />
          <p id="partner-offer-rate-hint" className="mt-1.5 text-xs leading-5 text-slate-500">
            {t('rateHint')}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 px-3 py-2.5" aria-live="polite">
          <p className="text-xs font-semibold text-slate-500">{t('previewLabel')}</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            {preview
              ? fmt.range(preview.from, preview.to ?? preview.from, preview.currency)
              : <span className="font-normal text-slate-500">{t('previewEmpty')}</span>}
          </p>
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="text-[15px] font-bold text-slate-900">{tPolicy('title')}</h3>
          <p className="text-[13px] leading-relaxed text-slate-600">{tPolicy('intro')}</p>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-start text-[12px]">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th scope="col" className="px-3 py-2 text-start font-medium">{tPolicy('columns.when')}</th>
                  <th scope="col" className="px-3 py-2 text-end font-medium">{tPolicy('columns.penalty')}</th>
                  <th scope="col" className="px-3 py-2 text-end font-medium">{tPolicy('columns.refund')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-slate-700">
                {POLICY_ROWS.map((row) => (
                  <tr key={row}>
                    <td className="px-3 py-2">{tPolicy(`rows.${row}.when`)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-end">{tPolicy(`rows.${row}.penalty`)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-end">{tPolicy(`rows.${row}.refund`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {!isOpen && (
          <div>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-[13px] leading-relaxed text-slate-700 focus-within:ring-2 focus-within:ring-primary">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => {
                  setAccepted(event.target.checked);
                  setAcceptError(undefined);
                }}
                disabled={busy}
                className="mt-0.5 size-4 shrink-0 accent-primary-700"
              />
              {t('acceptLabel')}
            </label>
            {acceptError && (
              <p className="mt-1 text-sm text-red-600" role="alert">
                {acceptError}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line p-4 lg:p-5">
        <Button onClick={submit} disabled={busy || !eligible} className="gap-1.5">
          <IconCircleCheck className="size-4" aria-hidden />
          {put.isLoading ? t('saving') : isOpen ? t('save') : t('open')}
        </Button>
        {isOpen && (
          <Button
            variant="outline"
            onClick={closeOffer}
            disabled={busy}
            className="border-red-100 text-red-700 hover:bg-red-50"
          >
            {close.isLoading ? t('saving') : t('closeOffer')}
          </Button>
        )}
        <Button variant="outline" onClick={onClose} disabled={busy} className="ms-auto">
          {t('cancel')}
        </Button>
      </div>
    </Modal>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-800">
      <IconAlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      {children}
    </p>
  );
}
