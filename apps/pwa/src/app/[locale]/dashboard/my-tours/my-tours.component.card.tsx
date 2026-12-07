'use client';

import {
  addOnText,
  capacityTones,
  formatStars,
  needsReconfirmation,
} from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import { Link } from '@/i18n/i18n.navigation';
import { Button } from '@/ui/atoms';
import {
  IconAlertTriangle,
  IconBuildingSkyscraper,
  IconCalendarEvent,
  IconChevronDown,
  IconCopy,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconPencil,
  IconPlaneDeparture,
  IconUsersGroup,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { MyTourSeatsField } from './my-tours.component.seats';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useMyTourFormat } from './my-tours.format';
import { useSetMyTourCapacity, useSetMyVariantCapacity } from './my-tours.api';
import { TourThumb } from './my-tours.component.images';
import {
  PartnerOfferModal,
  PartnerOfferSummary,
} from './my-tours.component.partner-offer';
import { isTerminalBlocker, MyTour, MyTourVariant } from './my-tours.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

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
  canWrite,
  canManagePartnerOffer,
  onChanged,
  onEdit,
  onDuplicate,
}: {
  tour: MyTour;
  /** Whether this member may change tour *content*. Capacity never asks. */
  canWrite: boolean;
  /**
   * Whether this member may open, re-rate or close the partner offer — the
   * owner's act (`partner-offer:write`). Others still see its state.
   */
  canManagePartnerOffer: boolean;
  onChanged: () => void;
  onEdit: (tour: MyTour) => void;
  onDuplicate: (tour: MyTour) => void;
}) {
  const t = useTranslations('dashboard.myTours.card');
  const tPartner = useTranslations('partnerOffer.card');
  const errorMessage = useApiErrorMessage();
  const fmt = useMyTourFormat();
  const [showOptions, setShowOptions] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const setCapacity = useSetMyTourCapacity(tour.id);

  const price = fmt.price(tour);
  const dates = fmt.dateRange(
    { iso: tour.departureDate, raw: tour.departureDateRaw },
    { iso: tour.returnDate, raw: tour.returnDateRaw },
  );
  const nights = fmt.nights(tour.nights);
  const basis = fmt.priceBasisLabel(tour.priceBasis);
  const confirmedAgo = fmt.relativeTime(tour.capacityConfirmedAt);
  const updatedAgo = fmt.relativeTime(tour.updatedAt);
  const headline = fmt.headline(tour);
  // The destination line only when it adds something: a tour with no title of
  // its own is already headlined by its destination, and "کیش · کیش" reads like
  // a bug. A destination we never learned still says so out loud (Invariant 4).
  const destination = tour.destination?.trim();
  const subtitle =
    destination === headline ? undefined : destination || fmt.unknown;
  const route =
    tour.origin?.trim() && destination
      ? t('route', { origin: tour.origin.trim(), destination })
      : subtitle;
  const isFilled = tour.capacityStatus === 'filled';
  // Flown, or gone from the source: nobody can book it, so asking the agency to
  // keep its capacity honest is busywork. The card says so and steps back.
  const isSettled = isTerminalBlocker(tour.listingBlocker);

  const flip = async () => {
    try {
      await setCapacity.submit({ status: isFilled ? 'available' : 'filled' });
      onChanged();
      toast.success(isFilled ? t('toastAvailable') : t('toastFilled'));
    } catch (error) {
      toast.error(errorMessage(error, t('toastError')));
    }
  };

  return (
    <article
      className={cn(
        'rounded-3xl border border-slate-200/70 bg-white p-4 shadow-sm lg:p-5',
        isSettled && 'bg-slate-50/60',
      )}
    >
      <div className="flex items-start gap-3">
        {/* The cover, only when there is one: a placeholder here would read as
            a photo, and the point is seeing at a glance which tours are bare. */}
        {tour.images.length > 0 && (
          <TourThumb
            src={tour.images[0]}
            alt={headline}
            className="size-16 shrink-0 rounded-2xl"
          />
        )}

        <div className="flex grow flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {/* `bdi` isolates it: a tour named in Persian sitting in an English
                page (or the reverse) otherwise reorders around the punctuation
                next to it, and the agency's own titles are the one thing here
                that is never in the reader's language. */}
            <h3 className="font-bold text-slate-900">
              <bdi>{headline}</bdi>
            </h3>
            {(route || nights) && (
              <p className="mt-1 text-sm text-slate-600">
                <bdi>{route}</bdi>
                {nights && (
                  <span className="text-slate-400">
                    {route ? ' · ' : ''}
                    {nights}
                  </span>
                )}
              </p>
            )}
            {tour.images.length > 1 && (
              <p className="mt-1 text-xs text-slate-400">
                {t('images', { count: tour.images.length })}
              </p>
            )}
          </div>

          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {fmt.sourceLabel(tour.source)}
          </span>
        </div>
      </div>

      <dl className="mt-4 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <Fact icon={<IconCalendarEvent className="size-4" />} label={t('when')}>
          {dates ?? fmt.unknown}
          {tour.departureCount > 0 && (
            <span className="block text-xs text-slate-500">
              {t('departureCount', { count: tour.departureCount })}
            </span>
          )}
        </Fact>
        <Fact
          icon={<IconBuildingSkyscraper className="size-4" />}
          label={t('hotel')}
        >
          {tour.variants.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowOptions((open) => !open)}
              aria-expanded={showOptions}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900"
            >
              {t('hotelOptions', { count: tour.variants.length })}
              <IconChevronDown
                className={cn(
                  'size-3.5 transition-transform',
                  showOptions && 'rotate-180',
                )}
              />
            </button>
          ) : (
            <>
              <bdi>
                {tour.hotelName?.trim() ||
                  tour.variants[0]?.hotelName?.trim() ||
                  fmt.unknown}
              </bdi>
              {formatStars(tour.hotelStars) && (
                <span className="ms-1 text-amber-500">
                  {formatStars(tour.hotelStars)}
                </span>
              )}
            </>
          )}
        </Fact>
        <Fact
          icon={<IconPlaneDeparture className="size-4" />}
          label={t('transport')}
        >
          <bdi>
            {tour.flightType?.trim() || tour.origin?.trim() || fmt.unknown}
          </bdi>
        </Fact>
      </dl>

      {showOptions && tour.variants.length > 0 && (
        <VariantList
          tourId={tour.id}
          variants={tour.variants}
          isSettled={isSettled}
          onChanged={onChanged}
        />
      )}

      {tour.qualityIssues.length > 0 && (
        <QualityNotice
          tour={tour}
          onFix={
            tour.canEditContent && canWrite ? () => onEdit(tour) : undefined
          }
        />
      )}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
        <div>
          {price.known ? (
            <p className="font-bold text-slate-900">
              {price.addOn
                ? // Mixed-currency: each end is "amount currency + add-on".
                  price.upperAmount
                  ? t('priceRangeMixed', {
                      from: `${price.amount} ${price.currency} ${addOnText(price.addOn)}`,
                      to: `${price.upperAmount} ${price.currency}${
                        price.upperAddOn ? ` ${addOnText(price.upperAddOn)}` : ''
                      }`,
                    })
                  : `${price.amount} ${price.currency} ${addOnText(price.addOn)}`
                : price.upperAmount
                ? t('priceRange', {
                    from: price.amount,
                    to: price.upperAmount,
                    currency: price.currency,
                  })
                : t('price', {
                    amount: price.amount,
                    currency: price.currency,
                  })}
            </p>
          ) : (
            <p className="font-medium text-slate-500">{t('priceUnknown')}</p>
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
            {fmt.capacityLabel(tour.capacityStatus)}
          </span>
          {!isSettled && (
            <Button
              size="sm"
              variant={isFilled ? 'outline' : 'primary'}
              onClick={flip}
              disabled={setCapacity.isLoading}
              className={cn(
                isFilled && 'border-slate-200 text-slate-600 hover:bg-slate-50',
              )}
            >
              {isFilled ? t('markAvailable') : t('markFilled')}
            </Button>
          )}
          {tour.canEditContent && canWrite && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onEdit(tour)}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <IconPencil className="size-4" />
              {t('edit')}
            </Button>
          )}
          {!tour.canEditContent && tour.sourceUrl && (
            <a
              href={tour.sourceUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50"
            >
              <IconExternalLink className="size-4" />
              {t('updateOnWebsite')}
            </a>
          )}
          {canManagePartnerOffer && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOfferOpen(true)}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <IconUsersGroup className="size-4" />
              {tPartner('manage')}
            </Button>
          )}
          {canWrite && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDuplicate(tour)}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <IconCopy className="size-4" />
              {t('duplicate')}
            </Button>
          )}
        </div>
      </div>

      {/* Capacity is a member's job on every tour, like the filled flip. */}
      {!isSettled && <MyTourSeatsField tour={tour} onChanged={onChanged} />}

      {tour.partnerOffer && (
        <div className="mt-3">
          <PartnerOfferSummary tour={tour} />
        </div>
      )}

      <Footnotes
        tour={tour}
        confirmedAgo={confirmedAgo}
        updatedAgo={updatedAgo}
        isSettled={isSettled}
      />

      {offerOpen && (
        <PartnerOfferModal
          tour={tour}
          onClose={() => setOfferOpen(false)}
          onChanged={onChanged}
        />
      )}
    </article>
  );
}

function QualityNotice({ tour, onFix }: { tour: MyTour; onFix?: () => void }) {
  const t = useTranslations('dashboard.myTours.card');
  const content = (
    <>
      <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>
        <span className="font-semibold">
          {t('needsAttention', { count: tour.qualityIssues.length })}
        </span>{' '}
        {tour.qualityIssues
          .map((issue) => t(`quality.${issue}`))
          .join(t('qualitySeparator'))}
      </span>
    </>
  );
  const className =
    'mt-3 flex w-full items-start gap-2 rounded-2xl bg-amber-50 px-3 py-2.5 text-start text-xs leading-5 text-amber-800';

  return onFix ? (
    <button type="button" onClick={onFix} className={className}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}

/**
 * The things that are true about this row but aren't its content: where it came
 * from and what that means for editing it, who decides its capacity from now
 * on, and whether a traveler sees it. Grouped so the card's body stays the tour
 * itself.
 */
function Footnotes({
  tour,
  confirmedAgo,
  updatedAgo,
  isSettled,
}: {
  tour: MyTour;
  confirmedAgo?: string;
  updatedAgo?: string;
  isSettled: boolean;
}) {
  const t = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();
  const blocker = tour.listingBlocker;

  return (
    <div className="mt-3 space-y-1.5 text-xs leading-5 text-slate-500">
      {/* Written out rather than left in a `title` tooltip: this is the answer
          to "why can't I edit this tour?", and the reader is on a phone, where
          a hover target is an answer nobody can reach. */}
      {!tour.canEditContent && <p>{fmt.sourceHint(tour.source)}</p>}

      {confirmedAgo && !isSettled && (
        <p>
          {t('confirmedByYou', { when: confirmedAgo })}
          {/* Stated because it changes who owns the field from now on: the
              crawl stops writing capacity once the agency has (`tour.sink.ts`),
              and an agency that doesn't know that would keep waiting for their
              site to "fix" it. */}
          {tour.source === 'website' && ` ${t('crawlKeepsCapacity')}`}
        </p>
      )}

      {tour.freshness.basis === 'source' ? (
        <>
          <p>
            {t('lastSeenOnSite', {
              when: fmt.relativeTime(tour.freshness.lastObservedAt) ?? fmt.unknown,
            })}
          </p>
          {/* What travelers are shown right now, said where the agency can
              act on it: their own site has to be read again. */}
          {needsReconfirmation(tour.freshness) && (
            <p className="font-medium text-amber-700">{t('travelersReconfirm')}</p>
          )}
        </>
      ) : (
        updatedAgo && <p>{t('updated', { when: updatedAgo })}</p>
      )}

      {tour.listedPublicly ? (
        <Link
          href={`/tours/${tour.id}`}
          className="inline-flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700"
        >
          <IconEye className="size-3.5" />
          {t('viewListing')}
        </Link>
      ) : (
        blocker && (
          <p className="inline-flex items-start gap-1.5 text-amber-700">
            <IconEyeOff className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {t('notListed', { reason: fmt.blockerLabel(blocker) })}
              {blocker === 'departed' && ` ${t('departedNote')}`}
            </span>
          </p>
        )
      )}

      {tour.sourceUrl && tour.canEditContent && (
        <a
          href={tour.sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-700"
        >
          <IconExternalLink className="size-3.5" />
          {t('sourceLink')}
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
  isSettled,
  onChanged,
}: {
  tourId: number;
  variants: MyTourVariant[];
  isSettled: boolean;
  onChanged: () => void;
}) {
  return (
    <ul className="mt-3 divide-y divide-slate-100 rounded-2xl bg-slate-50/70 px-3">
      {variants.map((variant) => (
        <VariantRow
          key={variant.id}
          tourId={tourId}
          variant={variant}
          isSettled={isSettled}
          onChanged={onChanged}
        />
      ))}
    </ul>
  );
}

function VariantRow({
  tourId,
  variant,
  isSettled,
  onChanged,
}: {
  tourId: number;
  variant: MyTourVariant;
  isSettled: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.card');
  const errorMessage = useApiErrorMessage();
  const fmt = useMyTourFormat();
  const setCapacity = useSetMyVariantCapacity(tourId, variant.id);
  const isFilled = variant.capacityStatus === 'filled';

  const flip = async () => {
    try {
      await setCapacity.submit({ status: isFilled ? 'available' : 'filled' });
      onChanged();
      toast.success(
        isFilled ? t('toastVariantAvailable') : t('toastVariantFilled'),
      );
    } catch (error) {
      toast.error(errorMessage(error, t('toastError')));
    }
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5 text-sm">
      <span className="min-w-0 text-slate-700">
        <bdi>{variant.hotelName?.trim() || fmt.unknown}</bdi>
        {formatStars(variant.hotelStars) && (
          <span className="ms-1 text-amber-500">
            {formatStars(variant.hotelStars)}
          </span>
        )}
        {variant.roomBasis && (
          <span className="text-slate-400">
            {' · '}
            <bdi>{variant.roomBasis}</bdi>
          </span>
        )}
      </span>

      <span className="flex items-center gap-2 whitespace-nowrap">
        <span className="text-slate-600">
          {variant.priceAmount != null
            ? fmt.amount(variant.priceAmount, variant.priceCurrency)
            : fmt.unknown}
          {variant.priceAmount != null &&
            variant.priceAddOnAmount != null &&
            ` + ${fmt.amount(variant.priceAddOnAmount, variant.priceAddOnCurrency)}`}
        </span>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[11px] ring-1',
            capacityTones[variant.capacityStatus],
          )}
        >
          {fmt.capacityLabel(variant.capacityStatus)}
        </span>
        {!isSettled && (
          <button
            type="button"
            onClick={flip}
            disabled={setCapacity.isLoading}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 transition hover:border-slate-300 hover:text-slate-800 disabled:opacity-50"
          >
            {isFilled ? t('variantMarkAvailable') : t('variantMarkFilled')}
          </button>
        )}
      </span>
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
