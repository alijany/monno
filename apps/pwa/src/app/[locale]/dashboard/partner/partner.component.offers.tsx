'use client';

import {
  DepartureWindow,
  departureWindows,
  departureWindowToFilter,
} from '@/app/[locale]/tours/tours.component.filters';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { onSaleTone, soldOutTone } from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconBolt,
  IconBuildingStore,
  IconCalendarEvent,
  IconCheck,
  IconMapSearch,
  IconMessage2Dollar,
  IconMoon,
  IconPhoto,
  IconPlus,
  IconSearch,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { useChangeSelection, usePartnerCatalog } from './partner.api';
import { ShareTourButton } from './partner.component.storefront';
import { usePartnerTourFormat } from './partner.format';
import {
  PARTNER_CATALOG_PAGE_SIZE,
  PartnerBookingPath,
  PartnerCatalogItem,
  PartnerEarnings,
  PartnerOfferPrice,
} from './partner.types';

const POLICY_ROWS = ['month', 'days21', 'hours72', 'late'] as const;

/**
 * The catalog of tours open to partners (E10-3), with the public listing's
 * two browse controls: where, and roughly when. The whole of the "Tours to
 * promote" page, so its first panel carries the page title.
 */
export function PartnerOffers({
  slug,
}: {
  /** The partner's storefront slug, for sharing a tour once it is on it. */
  slug: string;
}) {
  const t = useTranslations('partner.offers');
  const format = useFormatter();
  const [destination, setDestination] = useState('');
  const [debounced, setDebounced] = useState('');
  const [window, setWindow] = useState<DepartureWindow>('any');
  const [page, setPage] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(destination.trim()), 350);
    return () => clearTimeout(timer);
  }, [destination]);

  const filters = useMemo(
    () => ({
      destination: debounced || undefined,
      ...departureWindowToFilter(window),
      limit: PARTNER_CATALOG_PAGE_SIZE,
      offset: page * PARTNER_CATALOG_PAGE_SIZE,
    }),
    [debounced, window, page],
  );
  const filtered = !!debounced || window !== 'any';

  const { data, error, isLoading, refresh } = usePartnerCatalog(filters);
  const pageCount = data
    ? Math.ceil(data.total / PARTNER_CATALOG_PAGE_SIZE)
    : 0;

  return (
    <div className="flex flex-col gap-4">
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
        <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <label className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-line px-3 focus-within:ring-1 focus-within:ring-primary">
            <IconSearch className="size-4 shrink-0 text-slate-400" aria-hidden />
            <span className="sr-only">{t('destinationLabel')}</span>
            <input
              type="search"
              value={destination}
              onChange={(event) => {
                setDestination(event.target.value);
                setPage(0);
              }}
              placeholder={t('destinationPlaceholder')}
              className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400"
            />
          </label>
          <div
            role="group"
            aria-label={t('departureAria')}
            className="flex items-center gap-1 rounded-xl border border-line bg-canvas p-1"
          >
            {departureWindows.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setWindow(option);
                  setPage(0);
                }}
                aria-pressed={window === option}
                className={cn(
                  'min-h-9 flex-1 whitespace-nowrap rounded-lg px-3 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  window === option
                    ? 'bg-primary text-primary-ink'
                    : 'text-slate-500 hover:bg-white hover:text-brand-ink',
                )}
              >
                {t(`departure.${option}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex min-h-8 flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-[12px] font-medium text-slate-500" aria-live="polite">
            {data ? t('resultCount', { count: data.total }) : null}
          </p>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setDestination('');
                setDebounced('');
                setWindow('any');
                setPage(0);
              }}
              className="rounded-lg px-2 py-1 text-[12px] font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t('clear')}
            </button>
          )}
        </div>
      </header>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        isEmpty={(value) => !value.items.length}
        onRetry={refresh}
        errorTitle={t('errorTitle')}
        emptyMessage={filtered ? t('emptyFiltered') : t('empty')}
        emptyIcon={<IconMapSearch className="size-8 text-slate-300" aria-hidden />}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {data?.items.map((item) => (
            <OfferCard key={item.offerId} item={item} slug={slug} />
          ))}
        </div>
      </DataView>

      {pageCount > 1 && (
        <nav
          aria-label={t('paginationAria')}
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          {Array.from({ length: pageCount }).map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setPage(index)}
              aria-current={page === index ? 'page' : undefined}
              aria-label={t('pageAria', { page: index + 1 })}
              className={cn(
                'size-11 rounded-lg border text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                page === index
                  ? 'border-primary bg-primary text-primary-ink'
                  : 'border-line bg-white text-slate-600 hover:border-slate-300 hover:text-brand-ink',
              )}
            >
              {format.number(index + 1, 'integer')}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

/**
 * One offer, in the order a partner decides: what and when → who sells it →
 * what the traveler pays → what the partner earns → the terms. The storefront
 * toggle holds the end position so it never moves between locales. Each card
 * fills only its next step: adding the tour, then sharing it — a tour has a
 * storefront page to share only once it is on the storefront.
 */
function OfferCard({ item, slug }: { item: PartnerCatalogItem; slug: string }) {
  const t = useTranslations('partner.offers');
  const tTour = useTranslations('partner.tour');
  const fmt = usePartnerTourFormat();
  const errorMessage = useApiErrorMessage();
  const change = useChangeSelection();
  const { tour } = item;
  const headline = fmt.headline(tour);
  const destination = fmt.destination(tour);
  const nights = fmt.nights(tour.nights);

  const toggle = async () => {
    try {
      await change.submit(
        item.selected
          ? { action: 'unselect', offerId: item.offerId }
          : { action: 'select', offerId: item.offerId },
      );
      toast.success(item.selected ? t('toast.unselected') : t('toast.selected'));
    } catch (error) {
      toast.error(errorMessage(error, t('errors.change')));
    }
  };

  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-white',
        item.selected ? 'border-primary-300' : 'border-line',
      )}
    >
      <div className="relative aspect-[16/8] overflow-hidden bg-slate-100">
        <TourThumb src={tour.image} alt={destination ?? headline} />
        <span
          className={cn(
            'absolute top-3 start-3 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 backdrop-blur',
            item.soldOut ? soldOutTone : onSaleTone,
          )}
        >
          {item.soldOut ? tTour('soldOut') : tTour('onSale')}
        </span>
        {nights && (
          <span className="absolute top-3 end-3 flex items-center gap-1 rounded-lg bg-slate-950/55 px-2.5 py-1 text-[11px] text-white backdrop-blur-sm">
            <IconMoon size={13} stroke={1.75} aria-hidden />
            {nights}
          </span>
        )}
      </div>

      <div className="flex grow flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3 dir="auto" className="text-[15px] font-bold leading-snug text-slate-900">
            {headline}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-slate-500">
            <IconCalendarEvent className="size-3.5" aria-hidden />
            <span>{fmt.dates(tour)}</span>
            {tour.origin && (
              <>
                <span aria-hidden>·</span>
                <bdi dir="auto">{tTour('from', { origin: tour.origin })}</bdi>
              </>
            )}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-slate-500">
            <IconBuildingStore className="size-3.5 shrink-0" aria-hidden />
            <bdi dir="auto" className="truncate">{item.agencyName}</bdi>
          </p>
        </div>

        <div className="flex flex-col items-start gap-1.5">
          <PriceLine price={item.price} />
          <BookingPathBadge path={item.bookingPath} />
        </div>

        <EarningsBox
          earnings={item.earnings}
          commissionBasisPoints={item.commissionBasisPoints}
        />

        {!!item.services?.length && (
          <div>
            <p className="text-[11px] font-medium text-slate-500">{tTour('inclusions')}</p>
            <p dir="auto" className="mt-0.5 line-clamp-2 text-[12px] leading-5 text-slate-700">
              {item.services.join(' · ')}
            </p>
          </div>
        )}

        <PolicyDisclosure />

        {/* Side by side when the card is wide enough, stacked when it is not:
            neither label ever wraps or runs past the card's edge. */}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {item.selected && (
            <ShareTourButton
              slug={slug}
              tourId={tour.id}
              tourLabel={headline}
              variant="primary"
              className="min-w-[9rem] flex-1 whitespace-nowrap"
            />
          )}
          <Button
            variant={item.selected ? 'outline' : 'primary'}
            onClick={toggle}
            disabled={change.isLoading}
            aria-pressed={item.selected}
            aria-label={item.selected ? `${t('unselect')} — ${headline}` : `${t('select')} — ${headline}`}
            className={cn(
              'min-h-11 gap-1.5 whitespace-nowrap',
              item.selected ? 'min-w-[9rem] flex-1' : 'w-full',
            )}
          >
            {item.selected ? (
              <>
                <IconCheck className="size-4" aria-hidden />
                {t('selected')}
              </>
            ) : (
              <>
                <IconPlus className="size-4" aria-hidden />
                {t('select')}
              </>
            )}
          </Button>
        </div>
      </div>
    </article>
  );
}

export function PriceLine({ price }: { price: PartnerOfferPrice }) {
  const fmt = usePartnerTourFormat();
  return (
    <p className="text-[13px] text-slate-700">
      <span className="font-bold text-slate-900">{fmt.price(price)}</span>
      {price.from != null && price.basis !== 'unknown' && (
        <span className="text-slate-500"> · {fmt.basis(price)}</span>
      )}
    </p>
  );
}

/**
 * How the traveler a partner sends books this tour: paying at once converts
 * on the spot, a quote first means the traveler waits for the agency. Read
 * only — the agency sets it.
 */
export function BookingPathBadge({ path }: { path: PartnerBookingPath }) {
  const t = useTranslations('partner.bookingPath');
  const Icon = path === 'quote' ? IconMessage2Dollar : IconBolt;

  return (
    <p
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1',
        path === 'quote'
          ? 'bg-slate-50 text-slate-600 ring-slate-200'
          : 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{t('label')}: </span>
      {t(path)}
    </p>
  );
}

/**
 * The server's per-traveler figure; null when the tour lost its toman price.
 * That it is an estimate is said once, in each list's intro, not per card.
 */
export function EarningsBox({
  earnings,
  commissionBasisPoints,
}: {
  earnings: PartnerEarnings | null;
  commissionBasisPoints: number;
}) {
  const t = useTranslations('partner.tour');
  const fmt = usePartnerTourFormat();
  return (
    <div className="rounded-xl bg-emerald-50/70 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-[11px] font-semibold text-emerald-800">{t('earningsLabel')}</p>
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-100">
          {t('commission', { rate: fmt.rate(commissionBasisPoints) })}
        </span>
      </div>
      {earnings ? (
        <p className="mt-1 text-[15px] font-bold text-emerald-900">{fmt.earnings(earnings)}</p>
      ) : (
        <p className="mt-1 text-[12px] leading-5 text-slate-600">{t('earningsUnknown')}</p>
      )}
    </div>
  );
}

/** v1 has one policy; its text is the catalog's, the same the agency accepted. */
function PolicyDisclosure() {
  const tPolicy = useTranslations('partnerOffer.policy.standard_package_v1');
  return (
    <details className="group rounded-xl border border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[12px] font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
        <span>{tPolicy('title')}</span>
        <span aria-hidden className="text-slate-400 transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="border-t border-line px-3 py-2.5">
        <p className="text-[12px] leading-5 text-slate-600">{tPolicy('intro')}</p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-start text-[11px]">
            <thead className="text-slate-500">
              <tr>
                <th scope="col" className="py-1 pe-2 text-start font-medium">{tPolicy('columns.when')}</th>
                <th scope="col" className="py-1 pe-2 text-end font-medium">{tPolicy('columns.penalty')}</th>
                <th scope="col" className="py-1 text-end font-medium">{tPolicy('columns.refund')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-slate-700">
              {POLICY_ROWS.map((row) => (
                <tr key={row}>
                  <td className="py-1.5 pe-2">{tPolicy(`rows.${row}.when`)}</td>
                  <td className="whitespace-nowrap py-1.5 pe-2 text-end">{tPolicy(`rows.${row}.penalty`)}</td>
                  <td className="whitespace-nowrap py-1.5 text-end">{tPolicy(`rows.${row}.refund`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}

/** The tour's first photo, or a quiet placeholder when it has none or fails. */
export function TourThumb({
  src,
  alt,
  className,
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  // Remembers which source failed, so a different tour gets a fresh attempt.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && failedSrc !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={cn('h-full w-full object-cover', className)}
      />
    );
  }
  return (
    <div className={cn('flex h-full w-full items-center justify-center text-slate-300', className)}>
      <IconPhoto className="size-8" stroke={1.25} aria-hidden />
    </div>
  );
}
