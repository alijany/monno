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
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  CapacityChip,
  CapacityToggle,
  VariantList,
} from './my-tours.component.capacity';
import { FORM_STEP, MyTourFormStep } from './my-tours.component.form-modal';
import { TourThumb } from './my-tours.component.images';
import {
  PartnerOfferModal,
  PartnerOfferSummary,
} from './my-tours.component.partner-offer';
import { MyTourSeatsField } from './my-tours.component.seats';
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
 * One tour, managed as a whole (E4-4): what we know about it, its seats per
 * date, its hotel options, whether travellers and sales partners see it, and
 * where it came from.
 *
 * The main column is the tour's content, in the order an agency maintains it:
 * dates and seats change weekly, hotels and prices less often, the trip's
 * shape almost never. The side column is the tour's state. Each content
 * section's edit link opens the one tour form at the step that holds it.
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
        <div className="flex flex-wrap items-start gap-4">
          <TourThumb
            src={tour.images[0]}
            alt={headline}
            className="size-16 shrink-0 rounded-2xl lg:size-20"
          />
          <div className="min-w-0 grow basis-60">
            <h1 className="text-xl font-bold text-slate-900">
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
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {isSettled && tour.listingBlocker ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  <IconEyeOff className="size-3.5" aria-hidden />
                  {fmt.blockerLabel(tour.listingBlocker)}
                </span>
              ) : (
                <CapacityChip status={tour.capacityStatus} />
              )}
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                {fmt.sourceLabel(tour.source)}
              </span>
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
            canEdit ? () => onEdit(ISSUE_STEP[tour.qualityIssues[0]]) : undefined
          }
        />
      )}

      {/* On a phone the status comes straight after the header — «پر شد» is
          what most visits are for — and the rest of the side column after the
          content. On a wide screen all three sit in the side column. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <StatusPanel
            tour={tour}
            agencyActive={agencyActive}
            isSettled={isSettled}
            onChanged={onChanged}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <Section
            title={t('sections.departures')}
            action={editAction(t('sections.departures'), FORM_STEP.basics)}
          >
            <DatesSummary tour={tour} />
            {/* Seats are a member's job on every tour, like the filled flip;
                a tour nobody can book any more has none left to manage. */}
            {!isSettled && (
              <MyTourSeatsField tour={tour} onChanged={onChanged} plain />
            )}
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
              <Fact label={t('title')}>{tour.title?.trim() || fmt.unknown}</Fact>
            </dl>
          </Section>

          <Section
            title={t('sections.photos')}
            action={editAction(
              t('sections.photos'),
              FORM_STEP.review,
              t('managePhotos'),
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

        <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-2">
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
        className,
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

/** The next trip and how many more dates follow; seats list each date below. */
function DatesSummary({ tour }: { tour: MyTour }) {
  const tCard = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();
  const next = fmt.dateRange(
    { iso: tour.departureDate, raw: tour.departureDateRaw },
    { iso: tour.returnDate, raw: tour.returnDateRaw },
  );

  return (
    <p className="text-sm text-slate-700">
      <span className="text-slate-500">{tCard('when')}: </span>
      <bdi className="font-medium">{next ?? fmt.unknown}</bdi>
      {tour.departureCount > 1 && (
        <span className="text-slate-500">
          <span aria-hidden> · </span>
          {tCard('departureCount', { count: tour.departureCount })}
        </span>
      )}
    </p>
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

/** Capacity, and whether a traveller can see the tour at all — and why not. */
function StatusPanel({
  tour,
  agencyActive,
  isSettled,
  onChanged,
}: {
  tour: MyTour;
  agencyActive: boolean;
  isSettled: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.detail');
  const tCard = useTranslations('dashboard.myTours.card');
  const fmt = useMyTourFormat();
  const confirmedAgo = fmt.relativeTime(tour.capacityConfirmedAt);
  const blocker = tour.listingBlocker;

  return (
    <Section title={t('sections.status')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          {t('capacity')}
          <CapacityChip status={tour.capacityStatus} />
        </div>
        {!isSettled && <CapacityToggle tour={tour} onChanged={onChanged} />}
      </div>

      {confirmedAgo && !isSettled && (
        <p className="mt-2 text-[12px] leading-5 text-slate-500">
          {tCard('confirmedByYou', { when: confirmedAgo })}
          {/* The crawl stops writing capacity once the agency has
              (`tour.sink.ts`); without this they'd wait for their site to
              "fix" it. */}
          {tour.source === 'website' && ` ${tCard('crawlKeepsCapacity')}`}
        </p>
      )}

      <div className="mt-3 border-t border-line pt-3 text-sm leading-6">
        {tour.listedPublicly ? (
          <Link
            href={`/tours/${tour.id}`}
            className="inline-flex min-h-11 items-center gap-1.5 font-medium text-emerald-700 hover:text-emerald-800"
          >
            <IconEye className="size-4" aria-hidden />
            {tCard('viewListing')}
          </Link>
        ) : (
          <p className="flex items-start gap-1.5 text-amber-700">
            <IconEyeOff className="mt-1 size-4 shrink-0" aria-hidden />
            <span>
              {blocker
                ? tCard('notListed', { reason: fmt.blockerLabel(blocker) })
                : !agencyActive
                ? t('notListedAgency')
                : t('notListed')}
              {blocker === 'departed' && ` ${tCard('departedNote')}`}
            </span>
          </p>
        )}
        {/* What travellers are shown right now, said where the agency can act
            on it: their own site has to be read again. */}
        {tour.freshness.basis === 'source' &&
          needsReconfirmation(tour.freshness) && (
            <p className="mt-2 text-[12px] font-medium leading-5 text-amber-700">
              {tCard('travelersReconfirm')}
            </p>
          )}
      </div>
    </Section>
  );
}

function PartnerPanel({
  tour,
  canManage,
  onChanged,
}: {
  tour: MyTour;
  canManage: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.myTours.detail');
  const tPartner = useTranslations('partnerOffer.card');
  const [isOpen, setOpen] = useState(false);

  return (
    <Section title={t('sections.partner')}>
      {tour.partnerOffer ? (
        <PartnerOfferSummary tour={tour} />
      ) : (
        <p className="text-sm text-slate-500">{t('partnerNone')}</p>
      )}
      {canManage && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => setOpen(true)}
          className="mt-3 min-h-11 gap-1.5 border-line text-slate-700 hover:bg-canvas"
        >
          <IconUsersGroup className="size-4" aria-hidden />
          {tPartner('manage')}
        </Button>
      )}
      {isOpen && (
        <PartnerOfferModal
          tour={tour}
          onClose={() => setOpen(false)}
          onChanged={onChanged}
        />
      )}
    </Section>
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
