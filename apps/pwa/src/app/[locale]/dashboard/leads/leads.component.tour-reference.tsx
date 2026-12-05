'use client';

import { Link } from '@/i18n/i18n.navigation';
import type { ApiError } from '@/libs/api/api.types.error';
import { addOnText, needsReconfirmation } from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Modal } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconArrowRight,
  IconChevronLeft,
  IconExternalLink,
  IconSearch,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useLeadTime } from './leads.component.follow-up';
import { useReferenceTour, useReferenceTours } from './leads.tour.api';
import {
  summarizeTourPrice,
  TourPriceAddOn,
  TourPriceSummary,
} from './leads.tour.price';
import {
  CAPACITY_TONES,
  INITIAL_TOUR_REFERENCE,
  REFERENCE_CAPACITY_FILTERS,
  REFERENCE_PAGE_SIZE,
  REFERENCE_TOUR_VIEWS,
  ReferenceCapacityFilter,
  ReferenceTour,
  ReferenceTourOption,
  ReferenceTourView,
  TourCapacityStatus,
  TourPriceBasis,
  TourReferenceState,
} from './leads.tour.types';

const WIDE_QUERY = '(min-width: 1280px)';

/**
 * Whether there is room for the lead and the reference side by side. Below
 * that the reference is a sheet over the lead instead of a squeezed column.
 */
export function useWideReference(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener('change', notify);
      return () => query.removeEventListener('change', notify);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );
}

const selectClassName =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition-colors duration-200 ease-out focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary';

/**
 * Read-only reference to the agency's own tours, opened from a lead (engine
 * §2026-10 manual tour reference). Viewing records nothing: no selection, no
 * activity, no change to the lead. It is controlled — the parent holds where
 * the reader is, so closing and reopening returns to the same place and the
 * parent's own unfinished work is never touched.
 */
export function TourReference({
  state,
  onChange,
  onClose,
}: {
  state: TourReferenceState;
  onChange: (next: TourReferenceState) => void;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.leads.tourReference');
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex min-h-0 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 lg:px-5">
        <h2 id={headingId} className="text-[15px] font-bold text-slate-900">
          {t('title')}
        </h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="min-h-11 gap-1.5"
        >
          <IconX className="size-4" aria-hidden />
          {t('backToLead')}
        </Button>
      </header>
      <p className="border-b border-line bg-slate-50 px-4 py-2 text-[12px] leading-5 text-slate-500 lg:px-5">
        {t('viewingOnly')}
      </p>
      <div className="min-h-0 grow overflow-y-auto px-4 py-4 lg:px-5">
        {state.tourId ? (
          <TourDetail
            key={state.tourId}
            tourId={state.tourId}
            onBack={() => onChange({ ...state, tourId: null })}
          />
        ) : (
          <TourSearch state={state} onChange={onChange} />
        )}
      </div>
    </section>
  );
}

/**
 * The reference in the shared modal — a bottom sheet on a phone. The parent
 * stays mounted underneath, and the explicit "back to lead" closes it; Headless
 * UI returns focus to whichever control opened it.
 */
export function TourReferenceSheet({
  isOpen,
  onClose,
  state,
  onChange,
}: {
  isOpen: boolean;
  onClose: () => void;
  state: TourReferenceState;
  onChange: (next: TourReferenceState) => void;
}) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} className="lg:min-w-[720px]">
      <div className="flex h-[85vh] flex-col">
        <TourReference state={state} onChange={onChange} onClose={onClose} />
      </div>
    </Modal>
  );
}

/**
 * A reference opened from inside another modal (a lead or next-action form):
 * it keeps its own transient state, stacks above the form and leaves the form
 * mounted with whatever was typed.
 */
export function NestedTourReference() {
  const t = useTranslations('dashboard.leads.tourReference');
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<TourReferenceState>(INITIAL_TOUR_REFERENCE);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        className="gap-1.5 self-start text-primary-700"
      >
        <IconSearch className="size-4" aria-hidden />
        {t('open')}
      </Button>
      <TourReferenceSheet
        isOpen={open}
        onClose={() => setOpen(false)}
        state={state}
        onChange={setState}
      />
    </>
  );
}

// --- search ---

function TourSearch({
  state,
  onChange,
}: {
  state: TourReferenceState;
  onChange: (next: TourReferenceState) => void;
}) {
  const t = useTranslations('dashboard.leads.tourReference');
  const [text, setText] = useState(state.q);
  const inputRef = useRef<HTMLInputElement>(null);

  // Search waits for typing to settle, then starts again from the first page.
  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === state.q) return;
    const timer = setTimeout(
      () => onChange({ ...state, q: trimmed, page: 0 }),
      350,
    );
    return () => clearTimeout(timer);
  }, [text, state, onChange]);

  const { data, error, isLoading, isValidating, refresh } = useReferenceTours(
    state,
    true,
  );
  const pages = data ? Math.max(1, Math.ceil(data.total / REFERENCE_PAGE_SIZE)) : 1;

  return (
    <div className="flex flex-col gap-3">
      <label className="relative block">
        <span className="sr-only">{t('search.label')}</span>
        <IconSearch
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          aria-hidden
        />
        <input
          ref={inputRef}
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t('search.placeholder')}
          className="w-full rounded-xl border border-line bg-white py-2.5 pe-3 ps-10 text-sm text-slate-700 outline-none transition-colors duration-200 ease-out focus:border-primary focus:ring-1 focus:ring-primary"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className="sr-only">{t('search.viewLabel')}</span>
          <select
            value={state.view}
            onChange={(event) =>
              onChange({
                ...state,
                view: event.target.value as ReferenceTourView,
                page: 0,
              })
            }
            className={selectClassName}
          >
            {REFERENCE_TOUR_VIEWS.map((view) => (
              <option key={view} value={view}>
                {t(`search.view.${view}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">{t('search.capacityLabel')}</span>
          <select
            value={state.capacity}
            onChange={(event) =>
              onChange({
                ...state,
                capacity: event.target.value as ReferenceCapacityFilter,
                page: 0,
              })
            }
            className={selectClassName}
          >
            {REFERENCE_CAPACITY_FILTERS.map((capacity) => (
              <option key={capacity} value={capacity}>
                {t(`search.capacity.${capacity}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {data && (
        <p className="text-[12px] text-slate-500" aria-live="polite">
          {t('search.results', { count: data.total })}
        </p>
      )}

      <DataView
        data={data}
        error={error}
        isLoading={isLoading && !data}
        onRetry={refresh}
        errorMessage={t('search.loadError')}
        isEmpty={(value) => !value.items.length}
        emptyMessage={t('search.empty')}
        variant="inline"
        className={cn('transition-opacity', isValidating && data && 'opacity-60')}
      >
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {data?.items.map((tour) => (
            <TourRow
              key={tour.id}
              tour={tour}
              onOpen={() => onChange({ ...state, tourId: tour.id })}
            />
          ))}
        </ul>
      </DataView>

      {data && data.total > REFERENCE_PAGE_SIZE && (
        <nav className="flex items-center justify-between gap-2" aria-label={t('search.label')}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={state.page === 0 || isValidating}
            onClick={() => onChange({ ...state, page: state.page - 1 })}
          >
            {t('search.previous')}
          </Button>
          <span className="text-[12px] text-slate-500">
            {t('search.page', { page: state.page + 1, pages })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={state.page + 1 >= pages || isValidating}
            onClick={() => onChange({ ...state, page: state.page + 1 })}
          >
            {t('search.next')}
          </Button>
        </nav>
      )}
    </div>
  );
}

function TourRow({ tour, onOpen }: { tour: ReferenceTour; onOpen: () => void }) {
  const t = useTranslations('dashboard.leads.tourReference');
  const price = usePriceText();
  const tourDate = useTourDate();

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full items-center gap-3 p-3 text-start transition-colors duration-200 ease-out hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none"
      >
        <div className="min-w-0 grow">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 font-semibold text-slate-900">
              <bdi>{tour.title || t('detail.untitled')}</bdi>
            </span>
            <CapacityChip status={tour.capacityStatus} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-slate-500">
            <Route tour={tour} />
            <span aria-hidden>·</span>
            <span>
              {tourDate(tour.departureDate, tour.departureDateRaw) ?? t('row.noDate')}
            </span>
            <span aria-hidden>·</span>
            <span>{t('row.options', { count: tour.variants.length })}</span>
          </p>
          <p className="mt-0.5 text-[13px] text-slate-700">
            {price(summarizeTourPrice(tour))}
          </p>
        </div>
        <IconChevronLeft className="size-4 shrink-0 text-slate-400 ltr:rotate-180" aria-hidden />
      </button>
    </li>
  );
}

// --- detail ---

function TourDetail({ tourId, onBack }: { tourId: number; onBack: () => void }) {
  const t = useTranslations('dashboard.leads.tourReference');
  const time = useLeadTime();
  const { data, error, isLoading, isValidating, refresh, loadedAt } =
    useReferenceTour(tourId);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const notFound = (error as ApiError | undefined)?.status === 404;
  const tour = notFound ? undefined : data?.tour;

  return (
    <div className="flex flex-col gap-4">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onBack}
        className="min-h-11 gap-1.5 self-start"
      >
        <IconArrowRight className="size-4 ltr:rotate-180" aria-hidden />
        {t('backToResults')}
      </Button>

      {notFound ? (
        <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-6 text-amber-800">
          {t('detail.notFound')}
        </p>
      ) : !tour ? (
        <DataView
          data={data}
          error={error}
          isLoading={isLoading}
          onRetry={refresh}
          errorMessage={t('detail.loadError')}
          variant="inline"
        />
      ) : (
        <>
          {/* A failed refresh never passes the cached answer off as just checked. */}
          {error && loadedAt && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-6 text-amber-800">
              <span>{t('detail.stale', { time: time.dateTime(loadedAt) })}</span>
              <Button type="button" size="sm" variant="outline" onClick={refresh} disabled={isValidating}>
                {t('detail.retry')}
              </Button>
            </div>
          )}
          <TourFacts tour={tour} headingRef={headingRef} />
        </>
      )}
    </div>
  );
}

function TourFacts({
  tour,
  headingRef,
}: {
  tour: ReferenceTour;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const t = useTranslations('dashboard.leads.tourReference');
  const now = useNow({ updateInterval: 60_000 });
  const time = useLeadTime();
  const price = usePriceText();
  const tourDate = useTourDate();

  const departed =
    !!tour.departureDate && new Date(tour.departureDate).getTime() < now.getTime();
  const warnings = [
    departed && t('warnings.departed'),
    tour.sourcePresence === 'removed' && t('warnings.removed'),
    tour.sourcePresence === 'missing_once' && t('warnings.missingOnce'),
    needsReconfirmation(tour.freshness) && t('warnings.reconfirm'),
  ].filter((warning): warning is string => !!warning);

  const optionCapacities = new Set(
    tour.variants
      .map((option) => option.capacityStatus)
      .filter((status) => status !== 'unknown'),
  );
  // Recorded separately on purpose: a disagreement is shown, not reconciled.
  const capacityConflict =
    tour.capacityStatus !== 'unknown' &&
    optionCapacities.size > 0 &&
    !(optionCapacities.size === 1 && optionCapacities.has(tour.capacityStatus));

  return (
    <article className="flex flex-col gap-4">
      <div>
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-bold text-slate-900 outline-none"
        >
          <bdi>{tour.title || t('detail.untitled')}</bdi>
        </h3>
        <p className="mt-0.5 text-[13px] text-slate-600">
          <Route tour={tour} />
        </p>
      </div>

      {warnings.length > 0 && (
        <ul className="flex flex-col gap-2">
          {warnings.map((warning) => (
            <li
              key={warning}
              className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-6 text-amber-800"
            >
              <IconAlertTriangle className="mt-1 size-4 shrink-0" aria-hidden />
              {warning}
            </li>
          ))}
        </ul>
      )}

      {/* 1. Identity, dates, nights and the tour's own capacity. */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-line p-3 sm:grid-cols-4">
        <Fact label={t('detail.departure')}>
          {tourDate(tour.departureDate, tour.departureDateRaw) ?? t('detail.unknownDate')}
        </Fact>
        <Fact label={t('detail.return')}>
          {tourDate(tour.returnDate, tour.returnDateRaw) ?? t('detail.unknownDate')}
        </Fact>
        <Fact label={t('detail.nightsLabel')}>
          {tour.nights != null
            ? t('detail.nights', { count: tour.nights })
            : t('detail.unknownNights')}
        </Fact>
        <Fact label={t('detail.tourCapacity')}>
          <CapacityChip status={tour.capacityStatus} />
        </Fact>
        {!tour.variants.length && (
          <>
            <Fact label={t('detail.tourPrice')}>{price(summarizeTourPrice(tour))}</Fact>
            <Fact label={t('detail.tourHotel')}>
              {tour.hotelName ? <bdi>{tour.hotelName}</bdi> : t('detail.hotelUnstated')}
            </Fact>
          </>
        )}
        <Fact label={t('detail.tourFlight')}>
          {tour.flightType ? <bdi>{tour.flightType}</bdi> : t('detail.flightUnstated')}
        </Fact>
      </dl>

      {capacityConflict && (
        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-6 text-amber-800">
          {t('detail.capacityConflict')}
        </p>
      )}

      {/* 2. Each option with only its own facts. */}
      <section>
        <h4 className="text-[15px] font-bold text-slate-900">{t('detail.options')}</h4>
        {tour.variants.length > 1 && (
          <p className="mt-1 text-[13px] text-slate-600">{price(summarizeTourPrice(tour))}</p>
        )}
        {tour.variants.length ? (
          <ol className="mt-2 flex flex-col gap-2">
            {tour.variants.map((option) => (
              <OptionCard key={option.id} option={option} tourFlight={tour.flightType} />
            ))}
          </ol>
        ) : (
          <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
            {t('detail.noOptions')}
          </p>
        )}
      </section>

      {/* 3–4. Longer material, revealed on demand. */}
      <Disclosure title={t('detail.services')}>
        {tour.services?.length ? (
          <ul className="list-disc ps-5 text-sm leading-6 text-slate-700">
            {tour.services.map((service) => (
              <li key={service}>
                <bdi>{service}</bdi>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">{t('detail.servicesUnstated')}</p>
        )}
      </Disclosure>

      {tour.images.length > 0 && (
        <Disclosure title={t('detail.photos')}>
          <div className="grid grid-cols-3 gap-2">
            {tour.images.slice(0, 9).map((src, index) => (
              <ReferenceImage
                key={src}
                src={src}
                alt={t('detail.photoAlt', {
                  index: index + 1,
                  title: tour.title || t('detail.untitled'),
                })}
              />
            ))}
          </div>
        </Disclosure>
      )}

      {(tour.sourceUrl || tour.listedPublicly) && (
        <section className="flex flex-col gap-1">
          <h4 className="text-[13px] font-semibold text-slate-700">{t('detail.links')}</h4>
          <div className="flex flex-wrap gap-2">
            {tour.sourceUrl && (
              <a
                href={tour.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <IconExternalLink className="size-4" aria-hidden />
                {t('detail.sourceLink')}
                <span className="sr-only">{t('detail.opensNewTab')}</span>
              </a>
            )}
            {tour.listedPublicly && (
              <Link
                href={`/tours/${tour.id}`}
                target="_blank"
                rel="noopener"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <IconExternalLink className="size-4" aria-hidden />
                {t('detail.publicLink')}
                <span className="sr-only">{t('detail.opensNewTab')}</span>
              </Link>
            )}
          </div>
        </section>
      )}

      <Disclosure title={t('detail.provenance')}>
        <ul className="flex flex-col gap-1 text-[13px] leading-6 text-slate-600">
          <li>{t(tour.source === 'manual' ? 'detail.fromAgency' : 'detail.fromWebsite')}</li>
          {tour.freshness.basis === 'source' && (
            <li>
              {t('detail.observed', { time: time.dateTime(tour.freshness.lastObservedAt) })}
            </li>
          )}
          <li>{t('detail.updated', { time: time.dateTime(tour.updatedAt) })}</li>
          <li>
            {tour.capacityConfirmedAt
              ? t('detail.capacityConfirmed', { time: time.dateTime(tour.capacityConfirmedAt) })
              : t('detail.capacityNotConfirmed')}
          </li>
          <li className="text-slate-500">{t('detail.notValidity')}</li>
        </ul>
      </Disclosure>
    </article>
  );
}

function OptionCard({
  option,
  tourFlight,
}: {
  option: ReferenceTourOption;
  tourFlight?: string;
}) {
  const t = useTranslations('dashboard.leads.tourReference');
  const time = useLeadTime();
  const price = usePriceText();

  const optionPrice: TourPriceSummary =
    option.priceAmount != null
      ? {
          kind: 'amount',
          amount: option.priceAmount,
          currency: option.priceCurrency,
          addOn:
            option.priceAddOnAmount != null && option.priceAddOnCurrency
              ? {
                  amount: option.priceAddOnAmount,
                  currency: option.priceAddOnCurrency,
                }
              : undefined,
          basis: option.priceBasis,
        }
      : { kind: 'unstated' };

  return (
    <li className="rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-slate-900">
          {option.hotelName ? <bdi>{option.hotelName}</bdi> : t('detail.hotelUnstated')}
        </span>
        {option.hotelStars ? (
          <span className="text-[12px] text-amber-600" aria-label={`${option.hotelStars}★`}>
            {'★'.repeat(Math.min(option.hotelStars, 5))}
          </span>
        ) : null}
        <CapacityChip status={option.capacityStatus} />
      </div>
      <p className="mt-1 text-[13px] font-medium text-slate-800">{price(optionPrice)}</p>
      <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-[12px] text-slate-500">
        <span>
          {option.roomBasis ? <bdi>{option.roomBasis}</bdi> : t('detail.roomUnstated')}
        </span>
        <span aria-hidden>·</span>
        <span>
          {option.flightType ? (
            t('detail.flight', { flight: option.flightType })
          ) : tourFlight ? (
            t('detail.flightShared', { flight: tourFlight })
          ) : (
            t('detail.flightUnstated')
          )}
        </span>
        <span aria-hidden>·</span>
        <span>
          {option.capacityConfirmedAt
            ? t('detail.capacityConfirmed', { time: time.dateTime(option.capacityConfirmedAt) })
            : t('detail.capacityNotConfirmed')}
        </span>
      </p>
    </li>
  );
}

// --- small pieces ---

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-800">{children}</dd>
    </div>
  );
}

function Disclosure({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl border border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[13px] font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        {title}
        <IconChevronLeft
          className="size-4 text-slate-400 transition-transform duration-200 ease-out group-open:-rotate-90 ltr:rotate-180 ltr:group-open:rotate-90"
          aria-hidden
        />
      </summary>
      <div className="px-3 pb-3">{children}</div>
    </details>
  );
}

function CapacityChip({ status }: { status: TourCapacityStatus }) {
  const t = useTranslations('dashboard.leads.tourReference.capacity');
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium',
        CAPACITY_TONES[status],
      )}
    >
      {t(status)}
    </span>
  );
}

function Route({ tour }: { tour: ReferenceTour }) {
  const t = useTranslations('dashboard.leads.tourReference.row');
  if (tour.origin && tour.destination) {
    return <span>{t('route', { origin: tour.origin, destination: tour.destination })}</span>;
  }
  return tour.destination ? <bdi>{tour.destination}</bdi> : null;
}

function ReferenceImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    // Hotlinked from the agency's own site, like every tour photo here.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="aspect-square w-full rounded-lg object-cover"
    />
  );
}

/** A tour's calendar day, or the source's own text when it was never parsed. */
function useTourDate() {
  const format = useFormatter();
  return (iso?: string, raw?: string) =>
    iso
      ? format.dateTime(new Date(iso), { dateStyle: 'medium' })
      : raw
        ? raw
        : undefined;
}

/** Price text with its own currency and basis — never a converted or merged quote. */
function usePriceText() {
  const t = useTranslations('dashboard.leads.tourReference.price');
  const format = useFormatter();
  const currency = useCurrencyFormatter();
  const amount = (value: number) => format.number(value, 'integer');
  const basis = (value: TourPriceBasis) => t(`basis.${value}`);
  const addOn = (value?: TourPriceAddOn) =>
    value
      ? ` ${addOnText({ amount: amount(value.amount), currency: currency(value.currency) })}`
      : '';

  return (summary: TourPriceSummary): string => {
    switch (summary.kind) {
      case 'unstated':
        return t('unstated');
      case 'see_options':
        return t('seeOptions');
      case 'option_range':
        return `${t('optionRange', {
          min: amount(summary.min),
          max: amount(summary.max),
          currency: currency(summary.currency),
        })}${addOn(summary.addOn)} · ${basis(summary.basis)}`;
      case 'amount':
        return `${
          summary.to != null
            ? t('range', {
                min: amount(summary.amount),
                max: amount(summary.to),
                currency: currency(summary.currency),
              })
            : t('amount', {
                amount: amount(summary.amount),
                currency: currency(summary.currency),
              })
        }${addOn(summary.addOn)} · ${basis(summary.basis)}`;
    }
  };
}
