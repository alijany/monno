'use client';

import { useClarityTracking } from '@/components/clarity/clarity.hook.use-tracking';
import { Link } from '@/i18n/i18n.navigation';
import type { ApiError } from '@/libs/api/api.types.error';
import { Button, Input, isInternationalPhone, Modal, PhoneInput } from '@/ui/atoms';
import { IconCheck, IconInfoCircle, IconMessageQuestion, IconX } from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { FormEvent, useId, useState } from 'react';
import { useSubmitTourRequest } from './tours.request.api';
import {
  PublicTour,
  TOUR_REQUEST_LIMITS,
  TourRequestReceipt,
} from './tours.types';

interface Draft {
  name: string;
  phone: string;
  message: string;
  consent: boolean;
}

const EMPTY: Draft = { name: '', phone: '', message: '', consent: false };

type FieldErrors = Partial<Record<'name' | 'phone' | 'message' | 'consent', string>>;

/**
 * "Request information about this tour" — a callback request to the one
 * agency that published it (docs/engine/e7-public-site.md §Traveler requests).
 *
 * Not a booking: no account, no price lock, no promised response time. The
 * phone and source-site links beside it keep working whether or not this is
 * ever opened.
 *
 * The request key survives a failed attempt while the draft is unchanged, so
 * a retry after a lost response is answered with the same receipt instead of
 * sending the agency a second copy.
 */
export function TourRequestButton({
  tour,
  variant = 'secondary',
  className,
  compact = false,
}: {
  tour: PublicTour;
  variant?: 'primary' | 'secondary';
  className?: string;
  /** Icon-only, for the crowded mobile action bar; keeps its accessible name. */
  compact?: boolean;
}) {
  const t = useTranslations('tours.request');
  const { trackCustomEvent } = useClarityTracking();
  const [open, setOpen] = useState(false);
  // Remounted per opening after a success, so a sent form starts empty.
  const [session, setSession] = useState(0);

  return (
    <>
      <Button
        type="button"
        variant={variant}
        className={className}
        onClick={() => {
          setOpen(true);
          trackCustomEvent('tour_request_form_open');
        }}
      >
        {compact ? (
          <>
            <IconMessageQuestion className="size-5" aria-hidden />
            <span className="sr-only">{t('open')}</span>
          </>
        ) : (
          t('open')
        )}
      </Button>
      <TourRequestModal
        key={session}
        tour={tour}
        isOpen={open}
        onClose={(sent) => {
          setOpen(false);
          if (sent) setSession((value) => value + 1);
        }}
      />
    </>
  );
}

function TourRequestModal({
  tour,
  isOpen,
  onClose,
}: {
  tour: PublicTour;
  isOpen: boolean;
  onClose: (sent: boolean) => void;
}) {
  const t = useTranslations('tours.request');
  const format = useFormatter();
  const locale = useLocale();
  const id = useId();
  const { trackCustomEvent } = useClarityTracking();
  const { submit, isLoading } = useSubmitTourRequest(tour.id);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<TourRequestReceipt | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty =
    !receipt &&
    (!!draft.name.trim() || !!draft.phone || !!draft.message.trim() || draft.consent);

  const change = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    // A changed request is a different request.
    setRequestKey(null);
    setFormError(null);
    setConfirmDiscard(false);
  };

  const requestClose = () => {
    if (isLoading) return;
    if (dirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose(!!receipt);
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!isInternationalPhone(draft.phone)) next.phone = t('errors.phone');
    if (draft.name.trim().length > TOUR_REQUEST_LIMITS.name) {
      next.name = t('errors.tooLong', { max: TOUR_REQUEST_LIMITS.name });
    }
    if (draft.message.trim().length > TOUR_REQUEST_LIMITS.message) {
      next.message = t('errors.tooLong', { max: TOUR_REQUEST_LIMITS.message });
    }
    if (!draft.consent) next.consent = t('errors.consent');
    return next;
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    const key = requestKey ?? crypto.randomUUID();
    setRequestKey(key);
    setFormError(null);
    try {
      const result = await submit({
        requestKey: key,
        phone: draft.phone,
        name: draft.name.trim() || undefined,
        message: draft.message.trim() || undefined,
        consent: true,
        locale,
      });
      setReceipt(result);
      setDraft(EMPTY);
      // Counts only; never the phone, name or message.
      trackCustomEvent('tour_request_submitted');
    } catch (error) {
      // Everything typed stays; the same key makes a retry safe.
      setFormError(submitErrorMessage(error as ApiError, t));
    }
  };

  const isFilled = tour.capacityStatus === 'filled';
  const capacityUnknown =
    tour.capacityStatus !== 'available' && tour.capacityStatus !== 'filled';

  return (
    <Modal isOpen={isOpen} onClose={requestClose} className="lg:min-w-[560px]">
      <div className="flex max-h-[90vh] flex-col bg-white">
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900">
              {t('title', { agency: tour.agency.name })}
            </h2>
            {tour.title && (
              <p dir="auto" className="mt-0.5 truncate text-[12px] text-slate-500">
                {tour.title}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t('close')}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-canvas hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconX className="size-5" aria-hidden />
          </button>
        </header>

        {receipt ? (
          <div className="flex flex-col items-start gap-3 px-5 py-6" aria-live="polite">
            <span className="flex size-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
              <IconCheck className="size-6" aria-hidden />
            </span>
            <h3 className="text-[15px] font-bold text-slate-900">
              {t('success.title', { agency: receipt.agencyName })}
            </h3>
            <p className="text-sm leading-6 text-slate-600">{t('success.body')}</p>
            <dl className="w-full rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] text-slate-600">
              <div className="flex justify-between gap-3">
                <dt>{t('success.reference')}</dt>
                <dd dir="ltr" className="font-mono text-slate-800">
                  {receipt.receipt.slice(0, 8).toUpperCase()}
                </dd>
              </div>
              <div className="mt-1 flex justify-between gap-3">
                <dt>{t('success.sentAt')}</dt>
                <dd className="text-slate-800">
                  {format.dateTime(new Date(receipt.submittedAt), 'short')}{' '}
                  {format.dateTime(new Date(receipt.submittedAt), 'time')}
                </dd>
              </div>
            </dl>
            <Button type="button" onClick={() => onClose(true)} className="mt-1">
              {t('success.done')}
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-col">
            <fieldset disabled={isLoading} className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
              <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-5 text-slate-600">
                <IconInfoCircle className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
                <span>
                  {t('notBooking')}
                  {isFilled && <> {t('filledNote')}</>}
                  {capacityUnknown && <> {t('unknownCapacityNote')}</>}
                </span>
              </p>

              <PhoneInput
                label={t('phone')}
                value={draft.phone}
                onChange={(phone) => {
                  change({ phone });
                  if (errors.phone) setErrors({ ...errors, phone: undefined });
                }}
                error={errors.phone}
                autoComplete="tel"
                aria-required
                autoFocus
              />
              <Input
                label={t('name')}
                packageId={`${id}-name`}
                value={draft.name}
                onChange={(event) => change({ name: event.target.value })}
                placeholder={t('namePlaceholder')}
                autoComplete="name"
                dir="auto"
                error={errors.name}
              />
              <div>
                <Input
                  textarea
                  rows={4}
                  label={t('message')}
                  packageId={`${id}-message`}
                  value={draft.message}
                  onChange={(event) => change({ message: event.target.value })}
                  placeholder={t('messagePlaceholder')}
                  dir="auto"
                  error={errors.message}
                />
                <p className="mt-1 text-end text-[11px] text-slate-400">
                  {t('count', {
                    count: format.number(draft.message.trim().length),
                    max: format.number(TOUR_REQUEST_LIMITS.message),
                  })}
                </p>
              </div>

              <div>
                <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-6 text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.consent}
                    onChange={(event) => {
                      change({ consent: event.target.checked });
                      if (errors.consent) setErrors({ ...errors, consent: undefined });
                    }}
                    aria-invalid={!!errors.consent}
                    aria-describedby={errors.consent ? `${id}-consent-error` : undefined}
                    className="mt-1 size-4 shrink-0 accent-primary"
                  />
                  <span>
                    {t.rich('consent', {
                      agency: tour.agency.name,
                      privacy: (chunks) => (
                        <Link
                          href="/privacy#traveler-requests"
                          target="_blank"
                          className="font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4"
                        >
                          {chunks}
                        </Link>
                      ),
                    })}
                  </span>
                </label>
                {errors.consent && (
                  <p id={`${id}-consent-error`} role="alert" className="mt-1 text-sm text-red-600">
                    {errors.consent}
                  </p>
                )}
              </div>
            </fieldset>

            <footer className="flex flex-col gap-3 border-t border-line px-5 py-4">
              {confirmDiscard && (
                <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800 ring-1 ring-amber-100">
                  <span className="grow">{t('discard.body')}</span>
                  <Button type="button" size="sm" variant="outline" onClick={() => onClose(false)}>
                    {t('discard.confirm')}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDiscard(false)}>
                    {t('discard.keep')}
                  </Button>
                </div>
              )}
              {formError && (
                <p role="alert" className="text-sm text-red-600">
                  {formError}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={isLoading}>
                  {isLoading ? t('sending') : t('send')}
                </Button>
                <Button type="button" variant="outline" onClick={requestClose} disabled={isLoading}>
                  {t('cancel')}
                </Button>
              </div>
            </footer>
          </form>
        )}
      </div>
    </Modal>
  );
}

/**
 * The public catalog carries only the tours namespace, so the few codes this
 * form can receive are mapped here rather than through the shared resolver.
 */
function submitErrorMessage(
  error: ApiError | undefined,
  t: ReturnType<typeof useTranslations<'tours.request'>>,
): string {
  switch (error?.code) {
    case 'traveler_request.tour_unavailable':
      return t('errors.unavailable');
    case 'common.rate_limited':
      return t('errors.rateLimited');
    case 'traveler_request.key_conflict':
      return t('errors.conflict');
    case 'validation.failed':
      return t('errors.invalid');
    default:
      return t('errors.failed');
  }
}
