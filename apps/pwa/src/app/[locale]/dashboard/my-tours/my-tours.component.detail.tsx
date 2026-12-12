'use client';

import { Link } from '@/i18n/i18n.navigation';
import { formatStars, needsReconfirmation } from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import {
  IconAlertTriangle,
  IconCopy,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconPencil,
  IconUsersGroup,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { usePartnerOffer } from './my-tours.api';
import {
  CapacityChip,
  CapacityToggle,
  VariantList,
} from './my-tours.component.capacity';
import { FORM_STEP, MyTourFormStep } from './my-tours.component.form-modal';
import { InstantCheckoutPanel } from './my-tours.component.instant-checkout';
import { TourThumb } from './my-tours.component.images';
import {
  PartnerOfferModal,
  PartnerOfferSummary,
} from './my-tours.component.partner-offer';
import { TourBookingsPanel } from './my-tours.component.bookings';
import { MyTourSeatsList } from './my-tours.component.seats';
import { useMyTourFormat } from './my-tours.format';
import {
  isTerminalBlocker,
  MyTour,
  MyTourQualityIssue,
} from './my-tours.types';

/** Where each missing fact is entered, so «تکمیل» lands on the right step. */
const ISSUE_STEP: Record<MyTourQualityIssue, MyTourFormStep> = {
  'missing-date': FORM_STEP.basics,
  'missing-price': FORM_STEP.package,
  'missing-image': FORM_STEP.review,
};

/**
 * One tour, managed as a whole (E4-4).
 *
 * The header says what the tour is and whether a traveller can see it — a fact
 * about the whole tour, so it is said once, at the top. The main column is
 * then the tour in the order an agency maintains it: availability (the overall
 * «پر شد» and the seats on each date — one question, "can this still be sold,
 * and how much?") changes weekly, hotels and prices less often, the trip's
 * shape almost never. The side column holds what sits around the tour: its
 * bookings, how they arrive (instant checkout), selling through partners, and
 * where the tour came from.
 *
 * Content is editable only on a hand-entered tour (`canEditContent`); a crawled
 * one says where to change it instead. Capacity is a member's on every tour.
 */
export function MyTourDetail({
  tour,
  agencyActive,
  canWrite,
  canManagePartnerOffer,
  onChanged,
  onEdit,
  onDuplicate,
}: {
  tour: MyTour;
  /** Whether the agency itself is listed — the other reason a tour isn't. */
  agencyActive: boolean;
  canWrite: boolean;
  canManagePartnerOffer: boolean;
  onChanged: () => void;
  onEdit: (step: MyTourFormStep) => void;
  onDuplicate: () => void;
}) {
  const t = useTranslations('dashboard.myTours.detail');
  const tCard = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();

  const headline = fmt.headline(tour);
  const canEdit = tour.canEditContent && canWrite;
  const isSettled = isTerminalBlocker(tour.listingBlocker);
  const destination = tour.destination?.trim();
  const origin = tour.origin?.trim();
  const route =
    origin && destination
      ? tCard('route', { origin, destination })
      : destination || origin;
  const nights = fmt.nights(tour.nights);
  const meta = [route, nights].filter(Boolean) as string[];

  const editAction = (section: string, step: MyTourFormStep, label?: string) =>
    canEdit ? (
      <SectionAction
        label={label ?? tCard('edit')}
        aria={t('editSection', { section })}
        onClick={() => onEdit(step)}
      />
    ) : undefined;

  return (
    <>
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 grow basis-72 items-start gap-3 lg:gap-4">
            <TourThumb
              src={tour.images[0]}
              alt={headline}
              className="size-14 shrink-0 rounded-xl lg:size-20 lg:rounded-2xl"
            />
            <div className="min-w-0 grow">
              <h1 className="text-lg font-bold text-slate-900 lg:text-xl">
                <bdi>{headline}</bdi>
              </h1>
              {meta.length > 0 && (
                <p className="mt-1 text-sm text-slate-600">
                  {meta.map((part, index) => (
                    <span key={index}>
                      {index > 0 && <span aria-hidden> · </span>}
                      <bdi>{part}</bdi>
                    </span>
                  ))}
                </p>
              )}
              <Visibility tour={tour} agencyActive={agencyActive} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onEdit(FORM_STEP.basics)}
                className="min-h-11 gap-1.5 border-line text-slate-700 hover:bg-canvas"
              >
                <IconPencil className="size-4" aria-hidden />
                {tCard('edit')}
              </Button>
            )}
            {!tour.canEditContent && tour.sourceUrl && (
              <a
                href={tour.sourceUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <IconExternalLink className="size-4" aria-hidden />
                {tCard('updateOnWebsite')}
              </a>
            )}
            {canWrite && (
              <Button
                size="sm"
                variant="outline"
                onClick={onDuplicate}
                className="min-h-11 gap-1.5 border-line text-slate-700 hover:bg-canvas"
              >
                <IconCopy className="size-4" aria-hidden />
                {tCard('duplicate')}
              </Button>
            )}
          </div>
        </div>
      </header>

      {tour.qualityIssues.length > 0 && (
        <QualityNotice
          tour={tour}
          onFix={
            canEdit
              ? () => onEdit(ISSUE_STEP[tour.qualityIssues[0]])
              : undefined
          }
        />
      )}

      {/* What travellers are shown right now, said where the agency can act
          on it: their own site has to be read again. */}
      {!isSettled &&
        tour.freshness.basis === 'source' &&
        needsReconfirmation(tour.freshness) && (
          <Notice>{tCard('travelersReconfirm')}</Notice>
        )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Section
            title={t('sections.availability')}
            action={editAction(
              t('sections.availability'),
              FORM_STEP.basics,
              t('editDates')
            )}
          >
            <Availability
              tour={tour}
              isSettled={isSettled}
              onChanged={onChanged}
            />
          </Section>

          <Section
            title={t('sections.package')}
            action={editAction(t('sections.package'), FORM_STEP.package)}
          >
            <PackageSummary
              tour={tour}
              isSettled={isSettled}
              onChanged={onChanged}
            />
          </Section>

          <Section
            title={t('sections.trip')}
            action={editAction(t('sections.trip'), FORM_STEP.basics)}
          >
            <dl className="grid gap-2 sm:grid-cols-2">
              <Fact label={t('route')}>{route ?? fmt.unknown}</Fact>
              <Fact label={t('length')}>{nights ?? fmt.unknown}</Fact>
              <Fact label={tCard('transport')}>
                {tour.flightType?.trim() || fmt.unknown}
              </Fact>
              <Fact label={t('title')}>
                {tour.title?.trim() || fmt.unknown}
              </Fact>
            </dl>
          </Section>

          <Section
            title={t('sections.photos')}
            action={editAction(
              t('sections.photos'),
              FORM_STEP.review,
              t('managePhotos')
            )}
          >
            {tour.images.length ? (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {tour.images.map((src, index) => (
                  <li key={src}>
                    <TourThumb
                      src={src}
                      alt={t('photoAlt', { index: index + 1, tour: headline })}
                      className="aspect-square w-full rounded-xl"
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
                {t('noPhotos')}
              </p>
            )}
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <TourBookingsPanel tourId={tour.id} />
          {tour.partnerOffer && (
            <InstantCheckoutPanel
              tour={tour}
              canManage={canManagePartnerOffer}
              onEdit={canEdit ? onEdit : undefined}
            />
          )}
          {(canManagePartnerOffer || tour.partnerOffer) && (
            <PartnerPanel
              tour={tour}
              canManage={canManagePartnerOffer}
              onChanged={onChanged}
            />
          )}
          <SourcePanel tour={tour} />
        </div>
      </div>
    </>
  );
}

function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-line bg-white p-4 lg:p-5',
        className
      )}
    >
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function SectionAction({
  label,
  aria,
  onClick,
}: {
  label: string;
  aria: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={aria}
      className="-my-2 -me-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-medium text-primary-700 transition-colors duration-200 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <IconPencil className="size-3.5" aria-hidden />
      {label}
    </button>
  );
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
      <dt className="text-[12px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-slate-800">
        <bdi>{children}</bdi>
      </dd>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800 ring-1 ring-amber-100">
      <IconAlertTriangle className="mt-1 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/**
 * Whether a traveller can find this tour on Monno, and if not, why — the one
 * status about the whole tour rather than one of its parts.
 */
function Visibility({
  tour,
  agencyActive,
}: {
  tour: MyTour;
  agencyActive: boolean;
}) {
  const t = useTranslations('dashboard.myTours.detail');
  const tCard = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();
  const blocker = tour.listingBlocker;
  const isSettled = isTerminalBlocker(blocker);

  const chip = tour.listedPublicly ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-100">
      <IconEye className="size-3.5" aria-hidden />
      {t('visibility.listed')}
    </span>
  ) : (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
        isSettled
          ? 'bg-slate-50 text-slate-600 ring-slate-200'
          : 'bg-amber-50 text-amber-800 ring-amber-100'
      )}
    >
      <IconEyeOff className="size-3.5" aria-hidden />
      {blocker ? fmt.blockerLabel(blocker) : t('visibility.hidden')}
    </span>
  );

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {chip}
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
          {fmt.sourceLabel(tour.source)}
        </span>
      </div>
      {tour.listedPublicly ? (
        <Link
          href={`/tours/${tour.id}`}
          className="inline-flex min-h-8 items-center gap-1 text-[12px] font-medium text-emerald-700 hover:text-emerald-800"
        >
          {tCard('viewListing')}
          <IconExternalLink className="size-3.5" aria-hidden />
        </Link>
      ) : (
        <p className="text-[12px] leading-5 text-slate-500">
          {blocker
            ? tCard('notListed', { reason: fmt.blockerLabel(blocker) })
            : !agencyActive
            ? t('notListedAgency')
            : t('notListed')}
          {blocker === 'departed' && ` ${tCard('departedNote')}`}
        </p>
      )}
    </div>
  );
}

/**
 * «Can this tour still be sold, and how much of it?» — the overall flip and the
 * seats on each date, answered in one place. A tour nobody can book any more
 * keeps its dates for the record and drops the controls.
 */
function Availability({
  tour,
  isSettled,
  onChanged,
}: {
  tour: MyTour;
  isSettled: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.detail');
  const tCard = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();
  // The latest statement about any date; ISO strings sort as time.
  const confirmedAgo = fmt.relativeTime(
    tour.departures
      .flatMap((departure) => departure.soldOutConfirmedAt ?? [])
      .sort()
      .at(-1)
  );

  if (isSettled) {
    const dates = fmt.dateRange(
      { iso: tour.departureDate, raw: tour.departureDateRaw },
      { iso: tour.returnDate, raw: tour.returnDateRaw }
    );
    return (
      <div className="space-y-2">
        <p className="text-sm text-slate-700">
          <span className="text-slate-500">{tCard('when')}: </span>
          <bdi className="font-medium">{dates ?? fmt.unknown}</bdi>
        </p>
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
          {t('settledNote')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
            {t('capacity')}
            <CapacityChip soldOut={tour.soldOut} />
          </p>
          <p className="mt-1 text-[12px] leading-5 text-slate-500">
            {confirmedAgo
              ? tCard('confirmedByYou', { when: confirmedAgo })
              : t('capacityHelp')}
            {/* The crawl stops writing capacity once the agency has
                (`tour.sink.ts`); without this they'd wait for their site to
                "fix" it. */}
            {confirmedAgo &&
              tour.source === 'website' &&
              ` ${tCard('crawlKeepsCapacity')}`}
          </p>
        </div>
        <CapacityToggle tour={tour} onChanged={onChanged} />
      </div>

      <MyTourSeatsList tour={tour} onChanged={onChanged} />
    </div>
  );
}

/** The price as travellers read it, then the hotels it is made of. */
function PackageSummary({
  tour,
  isSettled,
  onChanged,
}: {
  tour: MyTour;
  isSettled: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.detail');
  const tCard = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();
  const price = fmt.priceText(tour);
  const basis = fmt.priceBasisLabel(tour.priceBasis);
  const stars = formatStars(tour.hotelStars);

  return (
    <div className="space-y-3">
      <p>
        {price ? (
          <span className="text-lg font-bold text-slate-900">{price}</span>
        ) : (
          <span className="font-medium text-slate-500">
            {tCard('priceUnknown')}
          </span>
        )}
        {price && basis && (
          <span className="ms-2 text-[12px] text-slate-500">{basis}</span>
        )}
      </p>

      {tour.variants.length > 0 ? (
        <div>
          <p className="mb-2 text-[12px] text-slate-500">
            {t('optionsHelp', { count: tour.variants.length })}
          </p>
          <VariantList
            tourId={tour.id}
            variants={tour.variants}
            isSettled={isSettled}
            onChanged={onChanged}
          />
        </div>
      ) : (
        <p className="text-sm text-slate-700">
          <span className="text-slate-500">{tCard('hotel')}: </span>
          <bdi>{tour.hotelName?.trim() || fmt.unknown}</bdi>
          {stars && <span className="ms-1 text-amber-500">{stars}</span>}
        </p>
      )}
    </div>
  );
}

function QualityNotice({ tour, onFix }: { tour: MyTour; onFix?: () => void }) {
  const t = useTranslations('dashboard.myTours.card');
  const tDetail = useTranslations('dashboard.myTours.detail');

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800 ring-1 ring-amber-100">
      <IconAlertTriangle className="size-4 shrink-0" aria-hidden />
      <p className="min-w-0 grow">
        <span className="font-semibold">
          {t('needsAttention', { count: tour.qualityIssues.length })}
        </span>{' '}
        {tour.qualityIssues
          .map((issue) => t(`quality.${issue}`))
          .join(t('qualitySeparator'))}
      </p>
      {onFix && (
        <Button
          size="sm"
          variant="outline"
          onClick={onFix}
          className="min-h-11 border-amber-200 bg-white text-amber-800 hover:bg-amber-100"
        >
          {tDetail('fixIssues')}
        </Button>
      )}
    </div>
  );
}

/**
 * Selling this tour through Monno's sales partners (E10-2): its terms as they
 * stand — rate, what a partner earns per traveller, since when, and the
 * cancellation policy accepted with it — and whether partners can see it.
 * The numbers are the server's (`GET …/partner-offer`), so the earnings here
 * and on the partner's side are floored the same way. Changing any of it is
 * the owner's act, in the offer modal.
 */
function PartnerPanel({
  tour,
  canManage,
  onChanged,
}: {
  tour: MyTour;
  canManage: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.detail.partner');
  const tSections = useTranslations('dashboard.myTours.detail.sections');
  const tModal = useTranslations('partnerOffer.modal');
  const fmt = useMyTourFormat();
  const format = useFormatter();
  const [isOpen, setOpen] = useState(false);
  const { data: state } = usePartnerOffer(tour.id);

  const offer = state?.offer ?? null;
  const status = offer?.status ?? tour.partnerOffer?.status;
  const basisPoints =
    offer?.commissionBasisPoints ?? tour.partnerOffer?.commissionBasisPoints;
  const day = (iso?: string) =>
    iso ? format.dateTime(new Date(iso), 'full') : undefined;
  const rate =
    basisPoints != null
      ? format.number(basisPoints / 10000, {
          style: 'percent',
          maximumFractionDigits: 2,
        })
      : undefined;
  const earnings = state?.preview
    ? fmt.range(
        state.preview.from,
        state.preview.to ?? state.preview.from,
        state.preview.currency
      )
    : undefined;
  const ineligible =
    state && !state.eligibility.eligible && state.eligibility.reason
      ? tModal(`ineligible.${state.eligibility.reason}`)
      : undefined;

  const handleClose = () => setOpen(false);

  return (
    <Section title={tSections('partner')}>
      {status ? (
        <PartnerOfferSummary tour={tour} />
      ) : (
        <p className="text-[13px] leading-6 text-slate-600">
          {tModal('intro')}
        </p>
      )}

      {status && (
        <dl className="mt-3 divide-y divide-line text-[13px]">
          {/* An open offer's rate is already on its badge. */}
          {status === 'closed' && (
            <PartnerFact label={t('rate')}>{rate ?? fmt.unknown}</PartnerFact>
          )}
          {status === 'open' && (
            <PartnerFact label={t('earnings')}>
              {earnings ?? fmt.unknown}
            </PartnerFact>
          )}
          {status === 'open' && offer?.openedAt && (
            <PartnerFact label={t('openSince')}>
              {day(offer.openedAt)}
            </PartnerFact>
          )}
          {status === 'closed' && offer?.closedAt && (
            <PartnerFact label={t('closedSince')}>
              {day(offer.closedAt)}
            </PartnerFact>
          )}
          {offer?.policyAcceptedAt && (
            <PartnerFact label={t('policy')}>
              {t('policyValue', { date: day(offer.policyAcceptedAt) ?? '' })}
            </PartnerFact>
          )}
        </dl>
      )}

      {status === 'open' && (
        <p className="mt-2 text-[12px] leading-5 text-slate-500">
          {t('earningsNote')}
        </p>
      )}

      {ineligible && status !== 'open' && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-5 text-amber-800">
          <IconAlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {ineligible}
        </p>
      )}

      {canManage ? (
        // Opening is refused while the tour can't be offered; the reason is
        // said above, so the button only appears when it can succeed.
        (status === 'open' || !ineligible) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setOpen(true)}
            className="mt-3 min-h-11 w-full gap-1.5 border-line text-slate-700 hover:bg-canvas"
          >
            <IconUsersGroup className="size-4" aria-hidden />
            {status === 'open'
              ? t('manage')
              : status === 'closed'
              ? t('reopen')
              : tModal('open')}
          </Button>
        )
      ) : (
        <p className="mt-3 text-[12px] leading-5 text-slate-500">
          {t('ownerOnly')}
        </p>
      )}

      {isOpen && (
        <PartnerOfferModal
          tour={tour}
          onClose={handleClose}
          onChanged={onChanged}
        />
      )}
    </Section>
  );
}

function PartnerFact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 first:pt-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-end font-medium text-slate-800">
        <bdi>{children}</bdi>
      </dd>
    </div>
  );
}

/**
 * Where the row came from and what that means for editing it — the answer to
 * "why can't I edit this tour?", written out because the reader is on a phone.
 */
function SourcePanel({ tour }: { tour: MyTour }) {
  const t = useTranslations('dashboard.myTours.detail');
  const tCard = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();
  const updatedAgo = fmt.relativeTime(tour.updatedAt);

  return (
    <Section title={t('sections.source')}>
      <div className="space-y-2 text-[12px] leading-5 text-slate-500">
        <p>{fmt.sourceHint(tour.source)}</p>
        {tour.freshness.basis === 'source' ? (
          <p>
            {tCard('lastSeenOnSite', {
              when:
                fmt.relativeTime(tour.freshness.lastObservedAt) ?? fmt.unknown,
            })}
          </p>
        ) : (
          updatedAgo && <p>{tCard('updated', { when: updatedAgo })}</p>
        )}
        {tour.sourceUrl && (
          <a
            href={tour.sourceUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex min-h-11 items-center gap-1.5 text-slate-600 hover:text-slate-800"
          >
            <IconExternalLink className="size-3.5" aria-hidden />
            {tCard('sourceLink')}
          </a>
        )}
      </div>
    </Section>
  );
}
