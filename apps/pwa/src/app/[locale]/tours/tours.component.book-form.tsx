'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { CancellationPolicy } from '@/components/booking/booking.component.cancellation-policy';
import { BookingDisclosure } from '@/components/booking/booking.component.disclosure';
import { PriceConversion } from '@/components/booking/booking.component.price-conversion';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { priceText } from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import {
  IconArrowRight,
  IconClockHour4,
  IconMinus,
  IconPlus,
  IconUserCheck,
} from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { FormEvent, useId, useState } from 'react';
import { useCreateTourOrder, useTourOrderPreview } from './tours.book.api';
import {
  PublicTour,
  TOUR_ORDER_NOTE_MAX,
  TOUR_ORDER_TRAVELERS_MAX,
  tourDestinationLabel,
} from './tours.types';

/**
 * Booking a tour on Monno (E10-7). Signed-in only: `ProtectedRoute` sends a
 * visitor through OTP login and back to this address.
 *
 * The form states the date, party and option; the server decides everything that
 * costs money — whether the departure can be paid now (final per-person price,
 * the agency's instant checkout, any entered seats) or the agency must quote
 * first, and the total. Before
 * submit it shows the agency, Monno's role, the support route and the
 * cancellation policy, which the traveler accepts explicitly.
 */
export function TourBookingForm({ tour }: { tour: PublicTour }) {
  return (
    <ProtectedRoute>
      <BookingScreen tour={tour} />
    </ProtectedRoute>
  );
}

function BookingScreen({ tour }: { tour: PublicTour }) {
  const t = useTranslations('booking.form');
  const locale = useLocale();
  const destination = tourDestinationLabel(tour, locale);
  const title = destination ?? tour.title ?? t('tourFallback');

  return (
    <div className="container mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <Link
        href={`/tours/${tour.id}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <IconArrowRight className="size-4 ltr:rotate-180" aria-hidden />
        {t('back')}
      </Link>
      <h1 className="mt-2 text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-2xl">
        {t('title')}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        <bdi>{title}</bdi>
      </p>

      {tour.bookable ? (
        <BookingFormBody tour={tour} />
      ) : (
        <section className="mt-6 rounded-2xl border border-line bg-white p-5">
          <p className="text-sm leading-6 text-slate-700">{t('notBookable')}</p>
          <Link href={`/tours/${tour.id}`} className="mt-4 inline-block">
            <Button size="sm">{t('notBookableAction')}</Button>
          </Link>
        </section>
      )}
    </div>
  );
}

function BookingFormBody({ tour }: { tour: PublicTour }) {
  const t = useTranslations('booking.form');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  const id = useId();
  const tDetail = useTranslations('tours.detail');
  const variants = tour.variants;
  // A filled date is not offered; the server refuses it too.
  const departures = tour.departures.filter(
    (departure) => departure.capacityStatus !== 'filled',
  );
  const [departureId, setDepartureId] = useState<number | undefined>(
    departures.length === 1 ? departures[0].id : undefined,
  );
  const [variantId, setVariantId] = useState<number | undefined>(
    variants.length === 1 ? variants[0].id : undefined,
  );
  const [count, setCount] = useState(1);
  const [note, setNote] = useState('');
  const [accepted, setAccepted] = useState(false);
  // One key per choice: a retry of the same submission replays it, and any
  // change makes it a different booking with a key of its own.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [errors, setErrors] = useState<{
    departure?: string;
    variant?: string;
    accept?: string;
    note?: string;
    form?: string;
  }>({});

  const needsDeparture = departures.length > 0;
  const needsVariant = variants.length > 0;
  const missingDeparture = needsDeparture && !departureId;
  const missingVariant = needsVariant && !variantId;
  const preview = useTourOrderPreview(
    tour.id,
    departureId,
    variantId,
    count,
    !missingDeparture && !missingVariant,
  );
  const create = useCreateTourOrder();
  const changed = () => {
    setRequestKey(crypto.randomUUID());
    setErrors((current) => ({ ...current, form: undefined }));
  };

  const terms = preview.data;
  const blocked = !!terms && !terms.seatsSufficient;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = {
      departure: missingDeparture ? t('departureRequired') : undefined,
      variant: missingVariant ? t('variantRequired') : undefined,
      accept: accepted ? undefined : t('acceptRequired'),
      note:
        note.trim().length > TOUR_ORDER_NOTE_MAX
          ? t('noteTooLong', { max: TOUR_ORDER_NOTE_MAX })
          : undefined,
    };
    setErrors(next);
    if (next.departure || next.variant || next.accept || next.note || blocked) {
      return;
    }

    try {
      const order = await create.submit({
        tourId: tour.id,
        departureId,
        variantId,
        travelerCount: count,
        travelerNote: note.trim() || undefined,
        requestKey,
        acceptPolicy: true,
      });
      router.push(`/orders/${order.reference}`);
    } catch (cause) {
      // The choice stays as entered; the next attempt replays the same key.
      setErrors({ form: errorMessage(cause, t('submitError')) });
      preview.refresh();
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
      <fieldset
        disabled={create.isLoading}
        className="flex min-w-0 flex-col gap-5 rounded-2xl border border-line bg-white p-4 lg:p-5"
      >
        <legend className="sr-only">{t('choiceLegend')}</legend>

        {needsDeparture && (
          <div
            role="radiogroup"
            aria-labelledby={`${id}-departure`}
            aria-invalid={!!errors.departure}
          >
            <p id={`${id}-departure`} className="mb-2 text-[13px] font-semibold text-slate-800">
              {t('departure')}
            </p>
            <div className="flex flex-col gap-2">
              {departures.map((departure) => {
                const from = format.dateTime(new Date(departure.departureDate), 'full');
                const to = departure.returnDate
                  ? format.dateTime(new Date(departure.returnDate), 'full')
                  : departure.returnDateRaw;
                return (
                  <label
                    key={departure.id}
                    className={cn(
                      'flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                      departureId === departure.id
                        ? 'border-primary bg-primary-50'
                        : 'border-line hover:bg-canvas',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="radio"
                        name={`${id}-departure`}
                        checked={departureId === departure.id}
                        onChange={() => {
                          setDepartureId(departure.id);
                          setErrors((current) => ({ ...current, departure: undefined }));
                          changed();
                        }}
                        className="accent-primary"
                      />
                      <span className="font-medium text-slate-800">
                        {to ? tDetail('departureSpan', { from, to }) : from}
                      </span>
                    </span>
                    {/* With hotel options the option's price is charged. */}
                    {!needsVariant && departure.priceAmount != null && (
                      <span className="ms-auto text-[12px] text-slate-600">
                        {priceText(
                          {
                            amount: departure.priceAmount,
                            currency: departure.priceCurrency,
                            addOnAmount: departure.priceAddOnAmount,
                            addOnCurrency: departure.priceAddOnCurrency,
                          },
                          {
                            amount: (value) => format.number(value, 'integer'),
                            currency: currencyName,
                          },
                        )}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
            {errors.departure && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errors.departure}
              </p>
            )}
          </div>
        )}
        {!needsDeparture && tour.departures.length > 0 && (
          <p className="text-[13px] leading-6 text-slate-600">{t('noOpenDates')}</p>
        )}

        {needsVariant && (
          <div
            role="radiogroup"
            aria-labelledby={`${id}-variant`}
            aria-invalid={!!errors.variant}
          >
            <p id={`${id}-variant`} className="mb-2 text-[13px] font-semibold text-slate-800">
              {t('variant')}
            </p>
            <div className="flex flex-col gap-2">
              {variants.map((variant) => (
                <label
                  key={variant.id}
                  className={cn(
                    'flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                    variantId === variant.id
                      ? 'border-primary bg-primary-50'
                      : 'border-line hover:bg-canvas',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <input
                      type="radio"
                      name={`${id}-variant`}
                      checked={variantId === variant.id}
                      onChange={() => {
                        setVariantId(variant.id);
                        setErrors((current) => ({ ...current, variant: undefined }));
                        changed();
                      }}
                      className="accent-primary"
                    />
                    <span dir="auto" className="truncate font-medium text-slate-800">
                      {variant.hotelName ?? t('unknownHotel')}
                    </span>
                    {variant.roomBasis && (
                      <span dir="auto" className="truncate text-[12px] text-slate-500">
                        {variant.roomBasis}
                      </span>
                    )}
                  </span>
                  <span className="ms-auto text-[12px] text-slate-600">
                    {variant.priceAmount != null
                      ? priceText(
                          {
                            amount: variant.priceAmount,
                            currency: variant.priceCurrency,
                            addOnAmount: variant.priceAddOnAmount,
                            addOnCurrency: variant.priceAddOnCurrency,
                          },
                          {
                            amount: (value) => format.number(value, 'integer'),
                            currency: currencyName,
                          },
                        )
                      : t('priceByAgency')}
                  </span>
                </label>
              ))}
            </div>
            {errors.variant && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errors.variant}
              </p>
            )}
          </div>
        )}

        <div>
          <p id={`${id}-count`} className="mb-2 text-[13px] font-semibold text-slate-800">
            {t('travelers')}
          </p>
          <div role="group" aria-labelledby={`${id}-count`} className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              aria-label={t('fewer')}
              disabled={count <= 1}
              onClick={() => {
                setCount((current) => Math.max(1, current - 1));
                changed();
              }}
              className="flex size-11 items-center justify-center !p-0"
            >
              <IconMinus className="size-4" aria-hidden />
            </Button>
            <output aria-live="polite" className="min-w-16 text-center text-lg font-bold text-slate-900">
              {t('travelerCount', { count })}
            </output>
            <Button
              type="button"
              variant="outline"
              aria-label={t('more')}
              disabled={count >= TOUR_ORDER_TRAVELERS_MAX}
              onClick={() => {
                setCount((current) => Math.min(TOUR_ORDER_TRAVELERS_MAX, current + 1));
                changed();
              }}
              className="flex size-11 items-center justify-center !p-0"
            >
              <IconPlus className="size-4" aria-hidden />
            </Button>
          </div>
        </div>

        <Input
          textarea
          rows={3}
          label={t('note')}
          packageId={`${id}-note`}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            changed();
          }}
          placeholder={t('notePlaceholder')}
          dir="auto"
          error={errors.note}
        />
      </fieldset>

      <TermsPanel
        terms={terms}
        loading={preview.isLoading || preview.isValidating}
        error={preview.error}
        missing={
          missingDeparture && missingVariant
            ? 'chooseBoth'
            : missingDeparture
              ? 'chooseDeparture'
              : missingVariant
                ? 'chooseVariant'
                : undefined
        }
        count={count}
        errorText={preview.error ? errorMessage(preview.error, t('previewError')) : undefined}
      />

      <BookingDisclosure agencyName={tour.agency.name} />

      <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <CancellationPolicy />
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-[13px] leading-relaxed text-slate-700 focus-within:ring-2 focus-within:ring-primary">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => {
              setAccepted(event.target.checked);
              setErrors((current) => ({ ...current, accept: undefined }));
            }}
            aria-invalid={!!errors.accept}
            className="mt-0.5 size-4 shrink-0 accent-primary-700"
          />
          {t('accept')}
        </label>
        {errors.accept && (
          <p role="alert" className="mt-1 text-sm text-red-600">
            {errors.accept}
          </p>
        )}
      </section>

      <div className="flex flex-col gap-2">
        {errors.form && (
          <p role="alert" className="text-sm text-red-600">
            {errors.form}
          </p>
        )}
        <Button type="submit" disabled={create.isLoading || blocked} className="min-h-12 w-full sm:w-auto sm:self-start">
          {create.isLoading
            ? t('submitting')
            : terms?.path === 'immediate'
              ? t('submitImmediate')
              : t('submitQuote')}
        </Button>
      </div>
    </form>
  );
}

/**
 * What happens next, as the server decided it for this party: pay now at a
 * stated total with seats held, or wait for the agency's quote.
 */
function TermsPanel({
  terms,
  loading,
  error,
  errorText,
  missing,
  count,
}: {
  terms: ReturnType<typeof useTourOrderPreview>['data'];
  loading: boolean;
  error: unknown;
  errorText?: string;
  /** The choice still to be made before the server can answer. */
  missing?: 'chooseBoth' | 'chooseDeparture' | 'chooseVariant';
  count: number;
}) {
  const t = useTranslations('booking.form.terms');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();

  let body: React.ReactNode;
  if (missing) {
    body = <p className="text-slate-500">{t(missing)}</p>;
  } else if (error && !terms) {
    body = <p role="alert" className="text-red-600">{errorText}</p>;
  } else if (!terms) {
    body = <p className="text-slate-500">{t('loading')}</p>;
  } else if (!terms.seatsSufficient) {
    body = (
      <p role="alert" className="font-medium text-rose-700">
        {terms.remainingSeats === 0
          ? t('soldOut')
          : t('notEnough', { remaining: format.number(terms.remainingSeats ?? 0), count })}
      </p>
    );
  } else if (terms.path === 'immediate' && terms.amountMinor != null) {
    body = (
      <>
        <p className="text-[11px] text-slate-500">{t('total')}</p>
        <p className="mt-0.5 text-2xl font-black tracking-tight text-slate-900">
          {format.number(terms.amountMinor, 'integer')}{' '}
          <span className="text-sm font-medium text-slate-500">
            {currencyName(terms.currencyCode ?? 'IRT')}
          </span>
        </p>
        <PriceConversion pricing={terms} className="mt-1" />
        <p className="mt-2 flex items-start gap-1.5 text-slate-600">
          <IconClockHour4 className="mt-0.5 size-4 shrink-0 text-primary-700" aria-hidden />
          {t('immediate', { minutes: format.number(terms.checkoutHoldMinutes) })}
        </p>
        {terms.remainingSeats != null && (
          <p className="mt-1 text-[12px] text-slate-500">
            {t('seatsLeft', { remaining: format.number(terms.remainingSeats) })}
          </p>
        )}
      </>
    );
  } else {
    body = (
      <p className="flex items-start gap-1.5 text-slate-700">
        <IconUserCheck className="mt-0.5 size-4 shrink-0 text-primary-700" aria-hidden />
        {t('quote')}
      </p>
    );
  }

  return (
    <section
      aria-live="polite"
      aria-busy={loading}
      className={cn(
        'rounded-2xl border border-line bg-white p-4 text-[13px] leading-6 transition-opacity lg:p-5',
        loading && terms && 'opacity-60',
      )}
    >
      <h2 className="mb-2 text-[15px] font-bold text-slate-900">{t('title')}</h2>
      {body}
    </section>
  );
}
