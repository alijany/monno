'use client';

import LoginPanel from '@/components/auth/auth.component.modal';
import { useAuth } from '@/components/auth/auth.context.provider';
import { CancellationPolicy } from '@/components/booking/booking.component.cancellation-policy';
import { BookingDisclosure } from '@/components/booking/booking.component.disclosure';
import { Link, usePathname, useRouter } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import type { ApiError } from '@/libs/api/api.types.error';
import { formatStars, priceText, soldOutTone } from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Input } from '@/ui/atoms';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconCircleCheck,
  IconClockHour4,
  IconCreditCard,
  IconMessage,
  IconMinus,
  IconPlus,
  IconSend,
  IconUserCheck,
  IconUserHeart,
} from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import {
  FormEvent,
  ReactNode,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useCreateTourOrder, useTourOrderPreview } from './tours.book.api';
import { BookingSummary } from './tours.component.book-summary';
import { OtherToursLink } from './tours.component.other-tours';
import { TourRequestButton } from './tours.component.request-form';
import {
  PUBLIC_SEATS_LEFT_MAX,
  PublicTour,
  TOUR_ORDER_NOTE_MAX,
  TOUR_ORDER_TRAVELERS_MAX,
  TourOrderPreview,
  tourDestinationLabel,
} from './tours.types';

/** The partner storefront this traveler was handed off from (E10-5). */
export interface BookingIntroducerLink {
  name: string;
  /** Their storefront page for this tour; null when storefronts are off. */
  href: string | null;
}

/** Public pill actions, as on the tour page. */
const ACTION =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const ACTION_PRIMARY = 'bg-primary text-primary-ink hover:bg-primary-600';
const ACTION_SECONDARY = 'bg-white text-slate-800 ring-1 ring-line hover:bg-slate-50';

/**
 * Booking a tour on monno (E10-7) — the checkout a partner storefront's
 * "Book on monno" lands on directly (E10-5).
 *
 * A checkout in steps, one on screen at a time: the trip (date, option,
 * party, note), then — for a guest only — signing in, then review and book.
 * Open to guests: signing in is a step inside the page (the embedded login
 * panel), not a wall in front of it, and it ends itself once the session
 * appears. Only placing the booking — and the server's preview of its price —
 * needs the session. The choices and the step are kept in session storage,
 * so a Google round trip or a reload returns to them.
 *
 * The form states the date, party and option; the server decides everything
 * that costs money — whether the departure can be paid now (final per-person
 * price, the agency's instant checkout, any entered seats) or the agency must
 * quote first, and the total. The review shows the agency, monno's role, the
 * support route and the cancellation policy directly above one action that
 * accepts the policy and places the booking.
 */
export function TourBookingForm({
  tour,
  introducer,
}: {
  tour: PublicTour;
  introducer?: BookingIntroducerLink;
}) {
  const t = useTranslations('booking.form');
  const locale = useLocale();
  const destination = tourDestinationLabel(tour, locale);
  const title = destination ?? tour.title ?? t('tourFallback');

  return (
    <div className="bg-white">
      <div className="container mx-auto max-w-6xl px-4 pb-16 pt-4 sm:px-6 md:px-8 lg:pb-24 lg:pt-6">
        <Link
          href={`/tours/${tour.id}`}
          className="-ms-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[13px] font-medium text-slate-600 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <IconArrowRight className="size-4 ltr:rotate-180" aria-hidden />
          {t('back')}
        </Link>
        <h1 className="mt-1 text-2xl font-black tracking-[-0.025em] text-brand-ink sm:text-[2rem]">
          {t('title')}
        </h1>

        {introducer && (
          <IntroducerNote
            introducer={introducer}
            agency={tour.agency.name}
            className="mt-4"
          />
        )}

        {tour.bookable && !tour.soldOut ? (
          <BookingFlow tour={tour} title={title} />
        ) : (
          <section className="mt-6 max-w-2xl rounded-3xl bg-surface-soft p-5 sm:p-6">
            <p className="text-sm leading-6 text-slate-700">
              {tour.soldOut ? t('soldOut') : t('notBookable')}
            </p>
            {tour.soldOut ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <TourRequestButton
                  tour={tour}
                  variant="primary"
                  className={cn(ACTION, ACTION_PRIMARY)}
                />
                {/* Sent by a partner, the way to other tours is back to their
                    storefront, in the note above. */}
                {!introducer && (
                  <OtherToursLink tour={tour} className={cn(ACTION, ACTION_SECONDARY)} />
                )}
              </div>
            ) : (
              <Link href={`/tours/${tour.id}`} className={cn(ACTION, ACTION_PRIMARY, 'mt-4')}>
                {t('notBookableAction')}
              </Link>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

/**
 * Where the traveler came from, for one arriving from a partner storefront:
 * the site changed under them, so the page says whose page sent them, who
 * does what, and how to go back.
 */
function IntroducerNote({
  introducer,
  agency,
  className,
}: {
  introducer: BookingIntroducerLink;
  agency: string;
  className?: string;
}) {
  const t = useTranslations('booking.form.introducer');
  // Isolated: a Latin name inside a Persian sentence must not reorder it.
  const name = `⁨${introducer.name}⁩`;
  const agencyName = `⁨${agency}⁩`;

  return (
    <section
      aria-label={t('aria')}
      className={cn(
        'flex flex-col gap-3 rounded-3xl bg-surface-soft p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-primary-700 ring-1 ring-line">
          <IconUserHeart className="size-5" stroke={1.8} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900">{t('title', { name })}</p>
          <p className="mt-0.5 text-sm leading-6 text-slate-700">
            {t('body', { name, agency: agencyName })}
          </p>
        </div>
      </div>
      {introducer.href && (
        <a
          href={introducer.href}
          className={cn(ACTION, 'min-h-11 shrink-0 bg-white px-4 text-[13px] text-slate-800 ring-1 ring-line hover:bg-slate-50')}
        >
          {t('back', { name })}
        </a>
      )}
    </section>
  );
}

/**
 * Waits for the first auth check only: `isLoading` also covers sending and
 * verifying a code, and gating on it would unmount the sign-in step halfway
 * (the same latch as `JoinFlow`). Until then nothing reads session storage,
 * so the server render and the first client render agree.
 */
function BookingFlow({ tour, title }: { tour: PublicTour; title: string }) {
  const { isAuthenticated, isLoading } = useAuth();
  const [authReady, setAuthReady] = useState(false);
  if (!authReady && !isLoading) setAuthReady(true);

  if (!authReady) {
    return (
      <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-10" aria-hidden>
        <div className="h-96 animate-pulse rounded-3xl bg-surface-soft motion-reduce:animate-none" />
        <div className="hidden h-80 animate-pulse rounded-3xl bg-surface-soft motion-reduce:animate-none lg:block" />
      </div>
    );
  }
  return <BookingBody tour={tour} title={title} signedIn={isAuthenticated} />;
}

type BookingStep = 'trip' | 'account' | 'review';

interface BookingDraft {
  departureId?: number;
  variantId?: number;
  count: number;
  note: string;
  /** The step the traveler was on, so a reload or Google returns there. */
  step?: BookingStep;
}

const draftKey = (tourId: number) => `booking-draft:${tourId}`;

/**
 * The traveler's choices for this tour as they left them — before a Google
 * sign-in round trip, or a reload — kept only where they still apply. The ids
 * are the open ones, so a date or hotel that filled up meanwhile is dropped.
 * The step returns only with both choices intact: never a review of a date or
 * hotel the traveler did not pick.
 */
function restoreDraft(
  tourId: number,
  departureIds: number[],
  variantIds: number[],
): BookingDraft {
  const fallback: BookingDraft = {
    departureId: departureIds.length === 1 ? departureIds[0] : undefined,
    variantId: variantIds.length === 1 ? variantIds[0] : undefined,
    count: 1,
    note: '',
  };
  try {
    const raw = sessionStorage.getItem(draftKey(tourId));
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<BookingDraft>;
    const departureId = departureIds.includes(saved.departureId ?? -1)
      ? saved.departureId
      : fallback.departureId;
    const variantId = variantIds.includes(saved.variantId ?? -1)
      ? saved.variantId
      : fallback.variantId;
    const intact =
      departureId === saved.departureId && variantId === saved.variantId;
    return {
      departureId,
      variantId,
      count:
        Number.isInteger(saved.count) &&
        saved.count! >= 1 &&
        saved.count! <= TOUR_ORDER_TRAVELERS_MAX
          ? saved.count!
          : 1,
      note: typeof saved.note === 'string' ? saved.note : '',
      step:
        intact && (saved.step === 'account' || saved.step === 'review')
          ? saved.step
          : undefined,
    };
  } catch {
    return fallback;
  }
}

function BookingBody({
  tour,
  title,
  signedIn,
}: {
  tour: PublicTour;
  title: string;
  signedIn: boolean;
}) {
  const t = useTranslations('booking.form');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const id = useId();
  const tDetail = useTranslations('tours.detail');
  // A full date or hotel is listed but cannot be chosen; the server refuses it
  // too. At least one of each kind is open, or the tour would be sold out.
  const { variants, departures } = tour;
  const needsVariant = variants.length > 0;

  const [initial] = useState(() =>
    restoreDraft(
      tour.id,
      departures.filter((item) => !item.soldOut).map((item) => item.id),
      variants.filter((item) => !item.soldOut).map((item) => item.id),
    ),
  );
  const [departureId, setDepartureId] = useState(initial.departureId);
  const [variantId, setVariantId] = useState(initial.variantId);
  const [count, setCount] = useState(initial.count);
  const [note, setNote] = useState(initial.note);
  // A later step is only resumed when the choices it rests on still stand.
  const [step, setStep] = useState<BookingStep>(() =>
    initial.step &&
    initial.departureId &&
    (!needsVariant || initial.variantId)
      ? initial.step
      : 'trip',
  );
  // Whoever arrived signed out keeps the sign-in step in the indicator, done,
  // after signing in; a traveler already signed in never sees it.
  const [startedAsGuest] = useState(!signedIn);
  // One key per choice: a retry of the same submission replays it, and any
  // change makes it a different booking with a key of its own.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [errors, setErrors] = useState<{
    departure?: string;
    variant?: string;
    note?: string;
    form?: string;
  }>({});
  const seatShortage = useSeatShortage();
  const departureGroup = useRef<HTMLDivElement>(null);
  const variantGroup = useRef<HTMLDivElement>(null);
  const travelersGroup = useRef<HTMLDivElement>(null);
  const noteField = useRef<HTMLDivElement>(null);
  const stepTop = useRef<HTMLDivElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const firstStepRender = useRef(true);

  // The sign-in step ends itself: the panel never navigates, so the session
  // appearing is the signal to move on. Adjusted during render, not in an
  // effect, so the review renders in the same pass.
  if (signedIn && step === 'account') setStep('review');
  // A session that ends mid-review (expired, signed out elsewhere) goes back
  // to signing in rather than to a form that cannot submit.
  if (!signedIn && step === 'review') setStep('account');

  useEffect(() => {
    const draft: BookingDraft = { departureId, variantId, count, note, step };
    sessionStorage.setItem(draftKey(tour.id), JSON.stringify(draft));
  }, [tour.id, departureId, variantId, count, note, step]);

  // A new step replaces the old one in place: bring its top into view and
  // move focus to its heading, so a screen reader announces where it is.
  useEffect(() => {
    if (firstStepRender.current) {
      firstStepRender.current = false;
      return;
    }
    stepTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    stepHeading.current?.focus({ preventScroll: true });
  }, [step]);

  const missingDeparture = !departureId;
  const missingVariant = needsVariant && !variantId;
  const preview = useTourOrderPreview(
    tour.id,
    departureId,
    variantId,
    count,
    signedIn && !missingDeparture && !missingVariant,
  );
  const create = useCreateTourOrder();
  const changed = () => {
    setRequestKey(crypto.randomUUID());
    setErrors((current) => ({ ...current, form: undefined }));
  };

  const terms = signedIn && !missingDeparture && !missingVariant ? preview.data : undefined;
  const blocked = !!terms && !terms.seatsSufficient;
  const selectedDeparture = departures.find((departure) => departure.id === departureId);
  const selectedVariant = variants.find((variant) => variant.id === variantId);
  // Known before signing in when few seats are left, so a party that does not
  // fit is told here and not after the account step.
  const seatsLeft = selectedDeparture?.seatsLeft;
  const partyTooBig = seatsLeft != null && seatsLeft < count;
  const priceFormatters = {
    amount: (value: number) => format.number(value, 'integer'),
    currency: currencyName,
  };

  const steps: { key: BookingStep; label: string; locked?: boolean }[] = [
    { key: 'trip', label: t('steps.trip') },
    ...(startedAsGuest || !signedIn
      ? [{ key: 'account' as const, label: t('steps.account'), locked: signedIn }]
      : []),
    { key: 'review', label: t('steps.review') },
  ];

  /** Brings a trip problem into view and focus. */
  const reveal = (group: HTMLDivElement | null) => {
    group?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    group
      ?.querySelector<HTMLElement>(
        'input:not(:disabled), textarea, button:not(:disabled)',
      )
      ?.focus({ preventScroll: true });
  };

  /** Checks the trip; false, with the problem shown, when it is incomplete. */
  const tripReady = () => {
    const next = {
      departure: missingDeparture ? t('departureRequired') : undefined,
      variant: missingVariant ? t('variantRequired') : undefined,
      note:
        note.trim().length > TOUR_ORDER_NOTE_MAX
          ? t('noteTooLong', { max: TOUR_ORDER_NOTE_MAX })
          : undefined,
    };
    setErrors(next);
    if (next.departure) reveal(departureGroup.current);
    else if (next.variant) reveal(variantGroup.current);
    else if (partyTooBig) reveal(travelersGroup.current);
    else if (next.note) reveal(noteField.current);
    return !next.departure && !next.variant && !partyTooBig && !next.note;
  };

  const continueFromTrip = () => {
    if (tripReady()) setStep(signedIn ? 'review' : 'account');
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    // The trip was checked on leaving it; a restored draft is checked here.
    if (!tripReady()) return setStep('trip');
    if (blocked) return;

    try {
      const order = await create.submit({
        tourId: tour.id,
        departureId,
        variantId,
        travelerCount: count,
        travelerNote: note.trim() || undefined,
        requestKey,
        // The submit's own label is the acceptance: "accept the policy and
        // book", directly under the policy table.
        acceptPolicy: true,
      });
      sessionStorage.removeItem(draftKey(tour.id));
      router.push(`/orders/${order.reference}`);
    } catch (cause) {
      // The choice stays as entered; the next attempt replays the same key.
      const { code, params } = cause as ApiError;
      setErrors({
        form:
          code === 'tour_order.insufficient_seats'
            ? seatShortage(Number(params?.remaining), count)
            : errorMessage(cause, t('submitError')),
      });
      preview.refresh();
    }
  };

  const changeTrip = (
    <button
      type="button"
      onClick={() => setStep('trip')}
      className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-[13px] font-semibold text-primary-700 transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {t('steps.changeTrip')}
    </button>
  );

  return (
    <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start lg:gap-10">
      <BookingSummary
        tour={tour}
        title={title}
        departure={selectedDeparture}
        variant={selectedVariant}
        count={count}
        terms={terms}
        signedIn={signedIn}
        className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1"
      />

      <div
        ref={stepTop}
        className="flex min-w-0 scroll-mt-24 flex-col gap-5 lg:col-start-1 lg:row-start-1"
      >
        <StepIndicator
          steps={steps}
          current={step}
          onSelect={(key) => setStep(key)}
        />

        {step === 'trip' && (
          <StepCard title={t('steps.trip')} id={`${id}-step`} headingRef={stepHeading}>
            <fieldset className="flex min-w-0 flex-col gap-6">
              <legend className="sr-only">{t('choiceLegend')}</legend>

              <OptionGroup
                ref={departureGroup}
                id={`${id}-departure`}
                label={t('departure')}
                error={errors.departure}
              >
                {departures.map((departure) => {
                  const from = departure.departureDate
                    ? format.dateTime(new Date(departure.departureDate), 'full')
                    : departure.departureDateRaw || t('dateByAgency');
                  const to = departure.returnDate
                    ? format.dateTime(new Date(departure.returnDate), 'full')
                    : departure.returnDateRaw;
                  return (
                    <OptionCard
                      key={departure.id}
                      name={`${id}-departure`}
                      checked={departureId === departure.id}
                      onSelect={() => {
                        setDepartureId(departure.id);
                        setErrors((current) => ({ ...current, departure: undefined }));
                        changed();
                      }}
                      label={to ? tDetail('departureSpan', { from, to }) : from}
                      soldOut={departure.soldOut}
                      detail={
                        departure.seatsLeft != null
                          ? tDetail('seatsLeft', { count: departure.seatsLeft })
                          : undefined
                      }
                      // With hotel options the option's price is charged.
                      aside={
                        !needsVariant && departure.priceAmount != null
                          ? priceText(
                              {
                                amount: departure.priceAmount,
                                currency: departure.priceCurrency,
                                addOnAmount: departure.priceAddOnAmount,
                                addOnCurrency: departure.priceAddOnCurrency,
                              },
                              priceFormatters,
                            )
                          : undefined
                      }
                    />
                  );
                })}
              </OptionGroup>

              {needsVariant && (
                <OptionGroup
                  ref={variantGroup}
                  id={`${id}-variant`}
                  label={t('variant')}
                  hint={t('variantHint')}
                  error={errors.variant}
                >
                  {variants.map((variant) => {
                    const stars = formatStars(variant.hotelStars);
                    return (
                      <OptionCard
                        key={variant.id}
                        name={`${id}-variant`}
                        checked={variantId === variant.id}
                        onSelect={() => {
                          setVariantId(variant.id);
                          setErrors((current) => ({ ...current, variant: undefined }));
                          changed();
                        }}
                        label={<bdi>{variant.hotelName ?? t('unknownHotel')}</bdi>}
                        soldOut={variant.soldOut}
                        detail={
                          stars || variant.roomBasis ? (
                            <>
                              {stars && (
                                <span className="text-amber-600" aria-hidden>
                                  {stars}
                                </span>
                              )}
                              {variant.roomBasis && <bdi>{variant.roomBasis}</bdi>}
                            </>
                          ) : undefined
                        }
                        aside={
                          variant.priceAmount != null
                            ? priceText(
                                {
                                  amount: variant.priceAmount,
                                  currency: variant.priceCurrency,
                                  addOnAmount: variant.priceAddOnAmount,
                                  addOnCurrency: variant.priceAddOnCurrency,
                                },
                                priceFormatters,
                              )
                            : t('priceByAgency')
                        }
                      />
                    );
                  })}
                </OptionGroup>
              )}

              <div
                ref={travelersGroup}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p id={`${id}-count`} className="text-sm font-bold text-slate-900">
                    {t('travelers')}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{t('travelersHint')}</p>
                </div>
                <div role="group" aria-labelledby={`${id}-count`} className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={t('fewer')}
                    disabled={count <= 1}
                    onClick={() => {
                      setCount((current) => Math.max(1, current - 1));
                      changed();
                    }}
                    className={STEPPER}
                  >
                    <IconMinus className="size-4" aria-hidden />
                  </button>
                  <output aria-live="polite" className="min-w-16 text-center text-base font-bold text-slate-900">
                    {t('travelerCount', { count })}
                  </output>
                  <button
                    type="button"
                    aria-label={t('more')}
                    disabled={count >= TOUR_ORDER_TRAVELERS_MAX}
                    onClick={() => {
                      setCount((current) => Math.min(TOUR_ORDER_TRAVELERS_MAX, current + 1));
                      changed();
                    }}
                    className={STEPPER}
                  >
                    <IconPlus className="size-4" aria-hidden />
                  </button>
                </div>
                {partyTooBig && (
                  <p role="alert" className="basis-full text-sm text-red-600">
                    {seatShortage(seatsLeft, count)}
                  </p>
                )}
              </div>

              <div ref={noteField}>
                <Input
                  textarea
                  rows={3}
                  label={t('note')}
                  packageId={`${id}-note`}
                  value={note}
                  onChange={(event) => {
                    setNote(event.target.value);
                    setErrors((current) => ({ ...current, note: undefined }));
                    changed();
                  }}
                  placeholder={t('notePlaceholder')}
                  dir="auto"
                  className="py-3 text-base"
                  containerClassName="text-sm"
                  error={errors.note}
                />
              </div>
            </fieldset>

            <div className="mt-6 flex border-t border-line pt-6">
              <button
                type="button"
                onClick={continueFromTrip}
                className={cn(ACTION, ACTION_PRIMARY, 'w-full sm:ms-auto sm:w-auto sm:min-w-48')}
              >
                {t('steps.continue')}
                <IconArrowLeft className="size-4 ltr:rotate-180" aria-hidden />
              </button>
            </div>
          </StepCard>
        )}

        {step === 'account' && (
          <section aria-labelledby={`${id}-step`} className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2
                id={`${id}-step`}
                ref={stepHeading}
                tabIndex={-1}
                className="text-lg font-black tracking-[-0.02em] text-brand-ink focus:outline-none"
              >
                {t('steps.account')}
              </h2>
              {changeTrip}
            </div>
            <Suspense
              fallback={
                <div className="h-96 animate-pulse rounded-3xl bg-surface-soft motion-reduce:animate-none" aria-hidden />
              }
            >
              <LoginPanel
                embedded={{
                  intent: 'booking',
                  returnTo: `${pathname}${window.location.search}`,
                }}
              />
            </Suspense>
          </section>
        )}

        {step === 'review' && (
          <StepCard
            title={t('steps.review')}
            id={`${id}-step`}
            headingRef={stepHeading}
            action={changeTrip}
          >
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
              {(user?.phone ?? user?.email) && (
                <p className="flex items-center gap-2 rounded-2xl bg-surface-soft px-4 py-3 text-sm text-slate-700">
                  <IconUserCheck className="size-5 shrink-0 text-primary-700" aria-hidden />
                  <span>
                    {t.rich('signedInAs', {
                      account: () => (
                        <bdi dir="ltr" className="font-semibold text-slate-900">
                          {user?.phone ?? user?.email}
                        </bdi>
                      ),
                    })}
                  </span>
                </p>
              )}

              <NextSteps
                terms={terms}
                loading={preview.isLoading || preview.isValidating}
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
                errorText={
                  preview.error && !terms
                    ? errorMessage(preview.error, t('previewError'))
                    : undefined
                }
              />

              <BookingDisclosure
                agencyName={tour.agency.name}
                className="rounded-none border-0 border-t p-0 pt-6 lg:p-0 lg:pt-6"
              />

              <div className="border-t border-line pt-6">
                <CancellationPolicy />
              </div>

              <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
                {/* The summary card carries the total beside the form on wide
                    screens; on a phone it is far above, so it is restated at
                    the point of commitment. */}
                {terms?.path === 'immediate' && terms.amountMinor != null && !blocked && (
                  <p className="flex items-baseline justify-between gap-3 text-sm text-slate-700 lg:hidden">
                    {t('summary.total')}
                    <span className="text-lg font-black text-slate-900">
                      {format.number(terms.amountMinor, 'integer')}{' '}
                      <span className="text-sm font-medium text-slate-600">
                        {currencyName(terms.currencyCode ?? 'IRT')}
                      </span>
                    </span>
                  </p>
                )}
                <button
                  type="submit"
                  disabled={create.isLoading || blocked}
                  className={cn(ACTION, ACTION_PRIMARY, 'w-full sm:ms-auto sm:w-auto sm:min-w-64')}
                >
                  {create.isLoading ? t('submitting') : t('submit')}
                </button>
              </div>
              {errors.form && (
                <p role="alert" className="-mt-3 text-sm text-red-600 sm:text-end">
                  {errors.form}
                </p>
              )}
            </form>
          </StepCard>
        )}
      </div>
    </div>
  );
}

const STEPPER =
  'flex size-11 items-center justify-center rounded-full text-slate-700 ring-1 ring-line transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40';

/**
 * Where the traveler is in the checkout. A finished step can be reopened by
 * its label, except signing in, which cannot be undone from here.
 */
function StepIndicator({
  steps,
  current,
  onSelect,
}: {
  steps: { key: BookingStep; label: string; locked?: boolean }[];
  current: BookingStep;
  onSelect: (step: BookingStep) => void;
}) {
  const t = useTranslations('booking.form.steps');
  const format = useFormatter();
  const currentIndex = steps.findIndex((item) => item.key === current);

  return (
    <ol aria-label={t('label')} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {steps.map((item, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        const content = (
          <>
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold',
                active
                  ? 'bg-primary text-primary-ink'
                  : done
                    ? 'bg-brand-ink text-white'
                    : 'bg-slate-100 text-slate-600',
              )}
            >
              {done ? (
                <IconCheck className="size-4" stroke={2.5} aria-hidden />
              ) : (
                format.number(index + 1)
              )}
            </span>
            {/* On a phone only the current step is named, so three steps
                fit one line; the others keep their label for screen readers. */}
            <span className={cn(!active && 'sr-only sm:not-sr-only')}>{item.label}</span>
            {done && <span className="sr-only">{t('completed')}</span>}
          </>
        );
        const tone = active
          ? 'font-bold text-brand-ink'
          : done
            ? 'font-semibold text-slate-700'
            : 'text-slate-500';

        return (
          <li
            key={item.key}
            aria-current={active ? 'step' : undefined}
            className="flex items-center gap-2"
          >
            {done && !item.locked ? (
              <button
                type="button"
                onClick={() => onSelect(item.key)}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-full pe-2 transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  tone,
                )}
              >
                {content}
              </button>
            ) : (
              <span className={cn('flex min-h-11 items-center gap-2', tone)}>{content}</span>
            )}
            {index < steps.length - 1 && <span aria-hidden className="h-px w-5 bg-line sm:w-8" />}
          </li>
        );
      })}
    </ol>
  );
}

/** One step's card: its heading (focused on arrival) and an optional action. */
function StepCard({
  title,
  id,
  headingRef,
  action,
  children,
}: {
  title: string;
  id: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="rounded-3xl border border-line bg-white p-4 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id={id}
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-black tracking-[-0.02em] text-brand-ink focus:outline-none"
        >
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function OptionGroup({
  ref,
  id,
  label,
  hint,
  error,
  children,
}: {
  ref: React.Ref<HTMLDivElement>;
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-labelledby={`${id}-label`}
      aria-describedby={error ? `${id}-error` : undefined}
      aria-invalid={!!error}
    >
      <p id={`${id}-label`} className="text-sm font-bold text-slate-900">
        {label}
      </p>
      {hint && <p className="mt-0.5 text-xs text-slate-600">{hint}</p>}
      <div className="mt-3 flex flex-col gap-2">{children}</div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * A selectable row: the brand ring marks the choice, as everywhere public. A
 * full one keeps its place and its price but cannot be chosen.
 */
function OptionCard({
  name,
  checked,
  onSelect,
  soldOut,
  label,
  detail,
  aside,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  soldOut: boolean;
  label: ReactNode;
  detail?: ReactNode;
  aside?: ReactNode;
}) {
  const t = useTranslations('tours.detail');

  return (
    <label
      className={cn(
        'flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors duration-200 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:focus-visible]:ring-offset-2',
        soldOut
          ? 'cursor-not-allowed border-line bg-surface-soft'
          : checked
            ? 'cursor-pointer border-primary bg-primary-50 ring-1 ring-primary'
            : 'cursor-pointer border-line hover:border-slate-300 hover:bg-slate-50',
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        disabled={soldOut}
        className="size-4 shrink-0 accent-primary"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <span className="min-w-0">
          <span
            className={cn(
              'block font-semibold',
              soldOut ? 'text-slate-600' : 'text-slate-900',
            )}
          >
            {label}
          </span>
          {detail && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
              {detail}
            </span>
          )}
        </span>
        {(aside || soldOut) && (
          <span className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-700 sm:text-end">
            {soldOut && (
              <span className={cn('rounded-full px-2.5 py-0.5 ring-1', soldOutTone)}>
                {t('soldOut')}
              </span>
            )}
            {aside && <span className={cn(soldOut && 'text-slate-600')}>{aside}</span>}
          </span>
        )}
      </span>
    </label>
  );
}

/**
 * Why a party does not fit the chosen date. The number is said only when few
 * seats are left, as on the tour page.
 */
function useSeatShortage() {
  const t = useTranslations('booking.form.terms');

  return (remaining: number, count: number) =>
    remaining <= PUBLIC_SEATS_LEFT_MAX
      ? t('notEnough', { remaining })
      : t('notEnoughParty', { count });
}

/**
 * What happens after submit, as the server decided it for this party: pay
 * now with seats held, then the agency's final confirmation; or the agency
 * quotes first and nothing is charged until then.
 */
function NextSteps({
  terms,
  loading,
  errorText,
  missing,
  count,
}: {
  terms?: TourOrderPreview;
  loading: boolean;
  errorText?: string;
  /** The choice still to be made before the server can answer. */
  missing?: 'chooseBoth' | 'chooseDeparture' | 'chooseVariant';
  count: number;
}) {
  const t = useTranslations('booking.form');
  const tDetail = useTranslations('tours.detail');
  const format = useFormatter();
  const seatShortage = useSeatShortage();

  let body: ReactNode;
  if (missing) {
    body = <p className="text-slate-600">{t(`terms.${missing}`)}</p>;
  } else if (errorText) {
    body = <p role="alert" className="text-red-600">{errorText}</p>;
  } else if (!terms) {
    body = <p className="text-slate-600">{t('terms.loading')}</p>;
  } else if (!terms.seatsSufficient) {
    body = (
      <p role="alert" className="font-medium text-red-700">
        {terms.remainingSeats === 0
          ? t('terms.soldOut')
          : seatShortage(terms.remainingSeats ?? 0, count)}
      </p>
    );
  } else {
    const steps =
      terms.path === 'immediate'
        ? [
            {
              icon: IconClockHour4,
              // Without a count there is no limit to hold seats against, so
              // the time to pay is all that can be promised.
              text: t(
                terms.remainingSeats == null
                  ? 'next.immediateNoCount'
                  : 'next.immediateHold',
                { minutes: format.number(terms.checkoutHoldMinutes) },
              ),
            },
            { icon: IconCreditCard, text: t('next.immediatePay') },
            { icon: IconCircleCheck, text: t('next.immediateConfirm') },
          ]
        : [
            { icon: IconSend, text: t('next.quoteSend') },
            { icon: IconMessage, text: t('next.quoteAnswer') },
            { icon: IconCreditCard, text: t('next.quotePay') },
          ];
    body = (
      <>
        <ol className="flex flex-col gap-3">
          {steps.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 text-slate-700">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-soft text-primary-700">
                <Icon className="size-4" stroke={1.8} aria-hidden />
              </span>
              <span className="pt-1">{text}</span>
            </li>
          ))}
        </ol>
        {terms.remainingSeats != null &&
          terms.remainingSeats <= PUBLIC_SEATS_LEFT_MAX && (
            <p className="mt-3 text-xs text-slate-600">
              {tDetail('seatsLeft', { count: terms.remainingSeats })}
            </p>
          )}
      </>
    );
  }

  return (
    <section
      aria-live="polite"
      aria-busy={loading}
      className={cn(
        'text-sm leading-6 transition-opacity duration-200',
        loading && terms && 'opacity-60',
      )}
    >
      <h3 className="mb-3 text-[15px] font-bold text-slate-900">{t('next.title')}</h3>
      {body}
    </section>
  );
}
