'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconAlertTriangle,
  IconChevronLeft,
  IconEyeOff,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { CapacityChip, CapacityToggle } from './my-tours.component.capacity';
import { TourThumb } from './my-tours.component.images';
import { useMyTourFormat } from './my-tours.format';
import { isTerminalBlocker, MyTour } from './my-tours.types';

/**
 * One tour in the agency's list (E4-4): enough to recognise it and see whether
 * it needs anything, plus the one act agencies come here for — «پر شد».
 *
 * Everything else — seats per date, hotel options, the partner offer, editing —
 * lives on the tour's own page, which the whole row opens. The row stays one
 * scannable height however many dates or hotels the tour has.
 *
 * The title link is stretched over the row (`after:inset-0`) instead of the row
 * being a link, so the capacity button inside it stays a real, separate button.
 */
export function MyTourCard({
  tour,
  onChanged,
}: {
  tour: MyTour;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();

  const headline = fmt.headline(tour);
  const destination = tour.destination?.trim();
  const origin = tour.origin?.trim();
  // A destination already in the headline isn't repeated: "کیش · کیش" reads
  // like a bug.
  const route =
    origin && destination
      ? t('route', { origin, destination })
      : destination !== headline
      ? destination
      : undefined;
  const nights = fmt.nights(tour.nights);
  const nextDate = fmt.dateRange(
    { iso: tour.departureDate, raw: tour.departureDateRaw },
    { iso: tour.returnDate, raw: tour.returnDateRaw },
  );
  // Its own part rather than folded into the date: a date read as raw text
  // from the agency's site is isolated, and the count must not reorder into it.
  const moreDates =
    nextDate && tour.departures.length > 1
      ? t('moreDates', { count: tour.departures.length - 1 })
      : undefined;
  const price = fmt.priceText(tour);
  const basis = fmt.priceBasisLabel(tour.priceBasis);
  // Flown, or gone from the source: nobody can book it, so the row says why
  // and stops asking for capacity.
  const isSettled = isTerminalBlocker(tour.listingBlocker);

  // The seats left on the next date, only once the agency has stated a count.
  // Seats left on a date or tour marked full can't be sold, so they aren't shown.
  const next = tour.departures[0];
  const seats =
    isSettled || next?.remaining == null
      ? undefined
      : next.remaining === 0
      ? t('seatsSoldOut')
      : tour.soldOut || next.soldOut
      ? undefined
      : t('seatsLeft', { count: next.remaining });

  const meta = [
    route,
    nights,
    nextDate ?? fmt.unknown,
    moreDates,
    fmt.sourceLabel(tour.source),
  ].filter(Boolean) as string[];

  return (
    <li
      className={cn(
        'relative flex gap-3 p-4 transition-colors duration-200 hover:bg-canvas/60 lg:p-5',
        isSettled && 'bg-slate-50/60',
      )}
    >
      <TourThumb
        src={tour.images[0]}
        alt={headline}
        className="size-14 shrink-0 rounded-xl"
      />

      <div className="flex min-w-0 grow flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 grow basis-60">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 font-semibold text-slate-900">
              <Link
                href={`/dashboard/my-tours/${tour.id}`}
                className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] focus-visible:ring-2 focus-visible:ring-primary"
              >
                {/* `bdi`: an agency's own title is the one string here that may
                    not be in the reader's language. */}
                <bdi>{headline}</bdi>
              </Link>
            </h3>
            {isSettled && tour.listingBlocker ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                <IconEyeOff className="size-3.5" aria-hidden />
                {fmt.blockerLabel(tour.listingBlocker)}
              </span>
            ) : (
              <CapacityChip soldOut={tour.soldOut} />
            )}
            {tour.qualityIssues.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-100">
                <IconAlertTriangle className="size-3.5" aria-hidden />
                {t('issuesChip', { count: tour.qualityIssues.length })}
              </span>
            )}
          </div>

          <p className="mt-1 text-[12px] leading-5 text-slate-500">
            {meta.map((part, index) => (
              <span key={index}>
                {index > 0 && <span aria-hidden> · </span>}
                <bdi>{part}</bdi>
              </span>
            ))}
          </p>

          <p className="mt-1 text-sm">
            {price ? (
              <span className="font-semibold text-slate-800">{price}</span>
            ) : (
              <span className="text-slate-500">{t('priceUnknown')}</span>
            )}
            {price && basis && (
              <span className="text-[12px] text-slate-500"> · {basis}</span>
            )}
            {seats && (
              <span className="text-[12px] text-slate-500"> · {seats}</span>
            )}
          </p>
        </div>

        <div className="ms-auto flex shrink-0 items-center gap-1">
          {/* Above the stretched link, so a tap here flips instead of opening. */}
          {!isSettled && (
            <CapacityToggle
              tour={tour}
              onChanged={onChanged}
              quiet
              className="relative z-10"
            />
          )}
          <IconChevronLeft
            className="size-5 text-slate-300 ltr:rotate-180"
            aria-hidden
          />
        </div>
      </div>
    </li>
  );
}

/** Shown once above the list when the agency itself isn't listed publicly yet. */
export function PendingAgencyNotice({ status }: { status: string }) {
  const t = useTranslations('dashboard.myTours');

  return (
    <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800 ring-1 ring-amber-100">
      <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>
        {status === 'suspended' ? t('agencySuspended') : t('agencyPending')}
      </span>
    </div>
  );
}
