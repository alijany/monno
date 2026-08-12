'use client';

import {
  capacityShortLabels,
  capacityTones,
  formatAmount,
  formatNights,
  formatPriceBasis,
  formatRelativeTime,
  formatStars,
  formatTourDateRange,
  formatTourPrice,
  UNKNOWN_LABEL,
} from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import {
  IconAlertTriangle,
  IconBuildingSkyscraper,
  IconCalendarEvent,
  IconChevronDown,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconPencil,
} from '@tabler/icons-react';
import { useFormatter } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import {
  useSetMyTourCapacity,
  useSetMyVariantCapacity,
} from './my-tours.api';
import { TourThumb } from './my-tours.component.images';
import {
  listingBlockerLabels,
  MyTour,
  MyTourVariant,
  sourceMeta,
  tourHeadline,
} from './my-tours.types';

/**
 * One tour as its own agency sees it (E4-4).
 *
 * A card rather than the admin list's table: the reader is a phone-first,
 * non-technical owner, and the two things they came to do — check what we know
 * and say "پر شد" — must both be reachable without a horizontal scroll.
 *
 * Missing values are rendered as an explicit «نامشخص» (Invariant 4). That is
 * deliberately not hidden: a blank price on this screen is how an agency finds
 * out our reading of their site has a gap.
 */
export function MyTourCard({
  tour,
  onChanged,
  onEdit,
}: {
  tour: MyTour;
  onChanged: () => void;
  onEdit: (tour: MyTour) => void;
}) {
  const [showOptions, setShowOptions] = useState(false);
  const setCapacity = useSetMyTourCapacity(tour.id);
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();

  const source = sourceMeta[tour.source];
  const price = formatTourPrice(tour, {
    amount: (value) => format.number(value, 'integer'),
    currency: currencyName,
  });
  const dates = formatTourDateRange(
    { iso: tour.departureDate, raw: tour.departureDateRaw },
    { iso: tour.returnDate, raw: tour.returnDateRaw },
  );
  const nights = formatNights(tour.nights);
  const basis = formatPriceBasis(tour.priceBasis);
  const confirmedAgo = formatRelativeTime(tour.capacityConfirmedAt);
  const isFilled = tour.capacityStatus === 'filled';

  const flip = async () => {
    try {
      await setCapacity.submit({ status: isFilled ? 'available' : 'filled' });
      onChanged();
      toast.success(
        isFilled ? 'ظرفیت این تور باز شد' : 'این تور تکمیل‌ظرفیت ثبت شد',
      );
    } catch (error) {
      toast.error(
        (error as { message?: string })?.message ?? 'ثبت ظرفیت انجام نشد',
      );
    }
  };

  return (
    <article className="rounded-3xl border border-slate-200/70 bg-white p-4 shadow-sm lg:p-5">
      <div className="flex items-start gap-3">
        {/* The cover, only when there is one: a placeholder here would read as
            a photo, and the point is seeing at a glance which tours are bare. */}
        {tour.images.length > 0 && (
          <TourThumb
            src={tour.images[0]}
            alt={tourHeadline(tour)}
            className="size-16 shrink-0 rounded-2xl"
          />
        )}

        <div className="flex grow flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900">{tourHeadline(tour)}</h3>
            <p className="mt-1 text-sm text-slate-600">
              {tour.destination?.trim() || UNKNOWN_LABEL}
              {nights && <span className="text-slate-400"> · {nights}</span>}
            </p>
            {tour.images.length > 1 && (
              <p className="mt-1 text-xs text-slate-400">
                {formatAmount(tour.images.length)} تصویر
              </p>
            )}
          </div>

          <span
            title={source.hint}
            className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600"
          >
            {source.label}
          </span>
        </div>
      </div>

      <dl className="mt-4 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
        <Fact icon={<IconCalendarEvent className="size-4" />} label="زمان">
          {dates ?? UNKNOWN_LABEL}
        </Fact>
        <Fact
          icon={<IconBuildingSkyscraper className="size-4" />}
          label="هتل"
        >
          {tour.variants.length > 1 ? (
            <button
              type="button"
              onClick={() => setShowOptions((open) => !open)}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900"
            >
              {formatAmount(tour.variants.length)} گزینه هتل
              <IconChevronDown
                className={cn(
                  'size-3.5 transition-transform',
                  showOptions && 'rotate-180',
                )}
              />
            </button>
          ) : (
            <>
              {tour.hotelName?.trim() ||
                tour.variants[0]?.hotelName?.trim() ||
                UNKNOWN_LABEL}
              {formatStars(tour.hotelStars) && (
                <span className="mr-1 text-amber-500">
                  {formatStars(tour.hotelStars)}
                </span>
              )}
            </>
          )}
        </Fact>
      </dl>

      {showOptions && tour.variants.length > 1 && (
        <VariantList
          tourId={tour.id}
          variants={tour.variants}
          onChanged={onChanged}
        />
      )}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
        <div>
          {price.known ? (
            <p className="font-bold text-slate-900">
              {price.upperAmount
                ? `از ${price.amount} تا ${price.upperAmount} ${price.currency}`
                : `${price.amount} ${price.currency}`}
            </p>
          ) : (
            <p className="font-medium text-slate-500">قیمت {UNKNOWN_LABEL}</p>
          )}
          {price.known && basis && (
            <p className="mt-0.5 text-xs text-slate-400">{basis}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-xs font-medium ring-1',
              capacityTones[tour.capacityStatus],
            )}
          >
            {capacityShortLabels[tour.capacityStatus]}
          </span>
          {tour.canEditContent && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onEdit(tour)}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <IconPencil className="size-4" />
              ویرایش
            </Button>
          )}
          <Button
            size="sm"
            variant={isFilled ? 'outline' : 'primary'}
            onClick={flip}
            disabled={setCapacity.isLoading}
            className={cn(
              isFilled && 'border-slate-200 text-slate-600 hover:bg-slate-50',
            )}
          >
            {isFilled ? 'ظرفیت باز شد' : 'پر شد'}
          </Button>
        </div>
      </div>

      <Footnotes tour={tour} confirmedAgo={confirmedAgo} />
    </article>
  );
}

/**
 * The three things that are true about this row but aren't its content: who
 * decides its capacity from now on, whether a traveler sees it, and where it
 * came from. Grouped so the card's body stays the tour itself.
 */
function Footnotes({
  tour,
  confirmedAgo,
}: {
  tour: MyTour;
  confirmedAgo?: string;
}) {
  const blocker = tour.listingBlocker;

  return (
    <div className="mt-3 space-y-1.5 text-xs leading-5 text-slate-500">
      {confirmedAgo && (
        <p>
          ظرفیت را شما ثبت کرده‌اید — {confirmedAgo}
          {/* Stated because it changes who owns the field from now on: the
              crawl stops writing capacity once the agency has (`tour.sink.ts`),
              and an agency that doesn't know that would keep waiting for their
              site to "fix" it. */}
          {tour.source === 'website' &&
            '. از این پس خوانش خودکار سایت، ظرفیت این تور را تغییر نمی‌دهد.'}
        </p>
      )}

      {tour.listedPublicly ? (
        <p className="inline-flex items-center gap-1.5 text-emerald-600">
          <IconEye className="size-3.5" />
          در فهرست عمومی وروی دیده می‌شود
        </p>
      ) : (
        blocker && (
          <p className="inline-flex items-center gap-1.5 text-amber-700">
            <IconEyeOff className="size-3.5" />
            در فهرست عمومی دیده نمی‌شود — {listingBlockerLabels[blocker]}
          </p>
        )
      )}

      {tour.sourceUrl && (
        <a
          href={tour.sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-700"
        >
          <IconExternalLink className="size-3.5" />
          صفحهٔ این تور در سایت شما
        </a>
      )}
    </div>
  );
}

function Fact({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[11px] text-slate-400">{label}</dt>
        <dd className="text-slate-700">{children}</dd>
      </div>
    </div>
  );
}

/**
 * Hotel options, each with its own capacity. A tour sells out one hotel at a
 * time far more often than all at once, so this flip is the fine-grained half
 * of the same act as the tour-level button — and, like it, works on a crawled
 * tour: the channel decides who owns *content*, never capacity.
 */
function VariantList({
  tourId,
  variants,
  onChanged,
}: {
  tourId: number;
  variants: MyTourVariant[];
  onChanged: () => void;
}) {
  return (
    <ul className="mt-3 divide-y divide-slate-100 rounded-2xl bg-slate-50/70 px-3">
      {variants.map((variant) => (
        <VariantRow
          key={variant.id}
          tourId={tourId}
          variant={variant}
          onChanged={onChanged}
        />
      ))}
    </ul>
  );
}

function VariantRow({
  tourId,
  variant,
  onChanged,
}: {
  tourId: number;
  variant: MyTourVariant;
  onChanged: () => void;
}) {
  const setCapacity = useSetMyVariantCapacity(tourId, variant.id);
  const isFilled = variant.capacityStatus === 'filled';
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();

  const flip = async () => {
    try {
      await setCapacity.submit({ status: isFilled ? 'available' : 'filled' });
      onChanged();
      toast.success(
        isFilled ? 'ظرفیت این گزینه باز شد' : 'این گزینه تکمیل‌ظرفیت ثبت شد',
      );
    } catch (error) {
      toast.error(
        (error as { message?: string })?.message ?? 'ثبت ظرفیت انجام نشد',
      );
    }
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5 text-sm">
      <span className="min-w-0 text-slate-700">
        {variant.hotelName?.trim() || UNKNOWN_LABEL}
        {formatStars(variant.hotelStars) && (
          <span className="mr-1 text-amber-500">
            {formatStars(variant.hotelStars)}
          </span>
        )}
        {variant.roomBasis && (
          <span className="text-slate-400"> · {variant.roomBasis}</span>
        )}
      </span>

      <span className="flex items-center gap-2 whitespace-nowrap">
        <span className="text-slate-600">
          {variant.priceAmount != null
            ? `${format.number(
                variant.priceAmount,
                'integer',
              )} ${currencyName(variant.priceCurrency)}`
            : UNKNOWN_LABEL}
        </span>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[11px] ring-1',
            capacityTones[variant.capacityStatus],
          )}
        >
          {capacityShortLabels[variant.capacityStatus]}
        </span>
        <button
          type="button"
          onClick={flip}
          disabled={setCapacity.isLoading}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 transition hover:border-slate-300 hover:text-slate-800 disabled:opacity-50"
        >
          {isFilled ? 'باز شد' : 'پر شد'}
        </button>
      </span>
    </li>
  );
}

/** Shown once above the list when the agency itself isn't listed publicly yet. */
export function PendingAgencyNotice({ status }: { status: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800 ring-1 ring-amber-100">
      <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>
        {status === 'suspended'
          ? 'حساب آژانس شما فعلاً غیرفعال است، بنابراین تورهای شما در فهرست عمومی وروی نمایش داده نمی‌شود. ثبت و ویرایش تورها مثل قبل کار می‌کند.'
          : 'آژانس شما هنوز تأیید نشده است، بنابراین تورهای شما در فهرست عمومی وروی نمایش داده نمی‌شود. ثبت تورها از همین حالا ممکن است و پس از تأیید، نمایش داده می‌شوند.'}
      </span>
    </div>
  );
}
