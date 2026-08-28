'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconPencil,
  IconSearchOff,
  IconWorldWww,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { ReactNode } from 'react';
import { toast } from 'react-toastify';
import { MyAgency } from './agency/agency.types';
import { useSetWebsiteDeclined } from './agency/website/website.api';
import { useMyAgencyOverview } from './dashboard.api';
import {
  MyAgencyOverview,
  WebsiteSync,
  websiteSyncTone,
} from './dashboard.types';

/**
 * «وضعیت تورهای شما» — the front door's primary outcome (E4-4).
 *
 * The dashboard's job is one question: are this agency's tours visible to
 * travelers, and what is the next move? Everything else on the screen —
 * Instagram, the checklist, the planner — is a means to that, so this card owns
 * the position under the header and the page's only primary action.
 *
 * Website ingestion lives in its lower half rather than in a card of its own,
 * because "how many of my tours are public" and "is my site still being read"
 * are two halves of the same answer; split across two panels the agency had to
 * assemble it themselves.
 */
export function TourOverviewCard({
  agency,
  canWrite,
  onWebsiteChanged,
}: {
  agency: MyAgency;
  canWrite: boolean;
  onWebsiteChanged: () => void;
}) {
  const t = useTranslations('dashboard.home.tours');
  const overview = useMyAgencyOverview();

  return (
    <DataView
      data={overview.data}
      error={overview.error}
      isLoading={overview.isLoading}
      // Only this read. A failed overview must not blank the header, the
      // checklist or the Instagram card — they are answered by other requests
      // that did not fail.
      onRetry={overview.refresh}
      errorMessage={t('loadError')}
    >
      {overview.data && (
        <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
          <TourSummary
            overview={overview.data}
            canWrite={canWrite}
          />
          <WebsiteSection
            sync={overview.data.websiteSync}
            website={agency.website}
            declined={agency.websiteDeclined}
            onChanged={() => {
              onWebsiteChanged();
              overview.refresh();
            }}
          />
        </section>
      )}
    </DataView>
  );
}

/**
 * The two things a counted message needs, because one value cannot do both job:
 * `value` is the number as the reader's locale writes it (Persian digits under
 * `fa`), and `count` is the raw number the catalog's ICU `plural` uses to pick
 * a form. Interpolating a *formatted* number would leave English saying
 * "1 tours"; interpolating a raw one would print Latin digits to a Persian
 * reader. Every counted string here takes both.
 */
function counted(format: ReturnType<typeof useFormatter>, count: number) {
  return { count, amount: format.number(count) };
}

/**
 * The visibility statement and the one primary action.
 *
 * The statement is state-specific rather than a count with a label: «۱۲ تور»
 * says nothing about whether a traveler can see them, and a pending agency
 * whose tours are all finished needs to be told the account is what is holding
 * them back, not the tours.
 */
function TourSummary({
  overview,
  canWrite,
}: {
  overview: MyAgencyOverview;
  canWrite: boolean;
}) {
  const t = useTranslations('dashboard.home.tours');
  const format = useFormatter();
  const { tours, agencyStatus } = overview;
  const ready = tours.readyForListing;

  // Nothing ready is the same sentence whatever the account status: telling a
  // pending agency that zero tours await approval names the wrong blocker.
  const statement =
    ready === 0
      ? t('none')
      : agencyStatus === 'pending'
        ? t('pending', counted(format, ready))
        : agencyStatus === 'suspended'
          ? t('suspended', counted(format, ready))
          : tours.publiclyListed > 0
            ? t('listed', counted(format, tours.publiclyListed))
            : t('none');

  const action = !canWrite
    ? t('view')
    : ready === 0
      ? t('addFirst')
      : t('manage');

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-700">{statement}</p>
        </div>

        {/* The page's only primary. It never opens the create modal from here:
            `/dashboard/my-tours` already owns that form and its state. */}
        <Link href="/dashboard/my-tours" className="shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          <Button size="sm">{action}</Button>
        </Link>
      </div>

      {ready === 0 && (
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          {t('noneHint')}
        </p>
      )}

      <TourFacts tours={tours} />
    </div>
  );
}

/** The supporting numbers, each rendered only when it has something to say. */
function TourFacts({ tours }: { tours: MyAgencyOverview['tours'] }) {
  const t = useTranslations('dashboard.home.tours');
  const format = useFormatter();

  const facts: ReactNode[] = [];

  if (tours.needsAttention > 0) {
    facts.push(
      <Fact
        key="attention"
        icon={<IconAlertTriangle className="size-4 text-amber-600" />}
        tone="text-amber-800"
      >
        {t('needsAttention', counted(format, tours.needsAttention))}
      </Fact>,
    );
  }

  if (tours.fromWebsite > 0) {
    facts.push(
      <Fact
        key="website"
        icon={<IconWorldWww className="size-4 text-slate-400" />}
      >
        {t('fromWebsite', counted(format, tours.fromWebsite))}
      </Fact>,
    );
  }

  if (tours.manual > 0) {
    facts.push(
      <Fact key="manual" icon={<IconPencil className="size-4 text-slate-400" />}>
        {t('manual', counted(format, tours.manual))}
      </Fact>,
    );
  }

  // Deliberately not "removed": the tour is still listed, and will stay listed
  // until a second complete read confirms it is gone (E4-4 `sourcePresence`).
  if (tours.awaitingSourceConfirmation > 0) {
    facts.push(
      <Fact
        key="source"
        icon={<IconSearchOff className="size-4 text-slate-400" />}
      >
        {t('awaitingSourceConfirmation', counted(format, tours.awaitingSourceConfirmation))}
      </Fact>,
    );
  }

  if (!facts.length) return null;

  return <ul className="mt-3 flex flex-col gap-2">{facts}</ul>;
}

function Fact({
  icon,
  tone = 'text-slate-600',
  children,
}: {
  icon: ReactNode;
  tone?: string;
  children: ReactNode;
}) {
  return (
    <li className={cn('flex items-start gap-2 text-[13px] leading-relaxed', tone)}>
      <span aria-hidden className="mt-0.5 shrink-0">
        {icon}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/**
 * The website half of the same answer: the offer, the recorded "we have none",
 * or where automatic reading currently stands.
 *
 * Its actions are deliberately secondary — the tour CTA above owns the only
 * primary on this screen, and an offer an agency without a site could never
 * satisfy must never wear one (§2.3/§2.4).
 */
function WebsiteSection({
  sync,
  website,
  declined,
  onChanged,
}: {
  sync: WebsiteSync | null;
  website?: MyAgency['website'];
  declined: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.home.website');
  const errorMessage = useApiErrorMessage();
  const { submit: setDeclined, isLoading } = useSetWebsiteDeclined();

  const answer = async (value: boolean) => {
    try {
      await setDeclined({ declined: value });
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, t('answerError')));
    }
  };

  // Answered "no": one muted line with a way back, not a section.
  if (!sync && declined) {
    return (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-4">
        <p className="flex min-w-0 items-center gap-2 text-[13px] text-slate-500">
          <IconWorldWww aria-hidden className="size-4 shrink-0 text-slate-400" />
          {t('declined')}
        </p>
        <button
          type="button"
          onClick={() => answer(false)}
          disabled={isLoading}
          className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 outline-none transition-colors duration-200 ease-out hover:bg-canvas hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {t('undoDeclined')}
        </button>
      </div>
    );
  }

  // Unanswered: the offer, and the other answer kept as quiet as it is
  // consequential.
  if (!sync) {
    return (
      <div className="mt-4 border-t border-line pt-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="flex min-w-0 items-start gap-2 text-[13px] leading-relaxed text-slate-600">
            <IconWorldWww
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-slate-400"
            />
            {t('empty')}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => answer(true)}
              disabled={isLoading}
              className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 outline-none transition-colors duration-200 ease-out hover:bg-canvas hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {t('noWebsite')}
            </button>
            <Link href="/dashboard/agency/website" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <Button size="sm" variant="outline">
                {t('add')}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <WebsiteSyncSection sync={sync} website={website} />;
}

function WebsiteSyncSection({
  sync,
  website,
}: {
  sync: WebsiteSync;
  website?: MyAgency['website'];
}) {
  const t = useTranslations('dashboard.home.website');
  const tSync = useTranslations('dashboard.home.sync');
  const format = useFormatter();

  const date = (value: string) => format.dateTime(new Date(value), 'full');

  // A failure reports when we last *tried*; everything else reports the last
  // read that actually worked, so a newer failure never erases an older success.
  //
  // `never_run` is the exception, and it is not cosmetic: that state says no
  // attempt is on record, so pairing it with «آخرین خواندن موفق» would put two
  // contradictory claims one line apart. The timestamp can outlive its job row,
  // and the state is the one the agency is being asked to believe.
  const timestamp =
    sync.state === 'never_run'
      ? undefined
      : sync.state === 'failed'
        ? sync.lastAttemptAt &&
          tSync('lastAttempt', { date: date(sync.lastAttemptAt) })
        : sync.lastSuccessfulAt &&
          tSync('lastSuccessful', { date: date(sync.lastSuccessfulAt) });

  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <IconWorldWww aria-hidden className="size-4 shrink-0 text-slate-400" />
          <h3 className="text-[13px] font-semibold text-slate-700">
            {tSync('heading')}
          </h3>
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
              websiteSyncTone[sync.state],
            )}
          >
            {tSync(`labels.${sync.state}`)}
          </span>
          {website && (
            <span
              dir="ltr"
              className="min-w-0 truncate text-[12px] text-slate-400"
            >
              {website.url.replace(/^https?:\/\//, '')}
            </span>
          )}
        </div>

        <Link href="/dashboard/agency/website" className="shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          <Button size="sm" variant="outline">
            {t('manage')}
          </Button>
        </Link>
      </div>

      <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
        <SyncStatement sync={sync} />
      </p>

      {timestamp && (
        <p className="mt-1 text-[12px] text-slate-400">{timestamp}</p>
      )}
    </div>
  );
}

/**
 * What the state means, in the agency's own terms.
 *
 * A failure says the attempt did not complete and points at the website
 * surface — never the raw error, and never a promise that something will retry
 * it, because nothing on this screen owns that.
 */
function SyncStatement({ sync }: { sync: WebsiteSync }) {
  const tSync = useTranslations('dashboard.home.sync');
  const format = useFormatter();

  if (sync.state === 'paused') {
    return <>{tSync(`paused.${sync.pauseReason ?? 'operations'}`)}</>;
  }

  if (sync.state === 'healthy' && sync.latestResult) {
    const { found, created, updated } = sync.latestResult;
    const counts = {
      ...counted(format, found),
      found: format.number(found),
      created: format.number(created),
      updated: format.number(updated),
    };

    if (created > 0 && updated > 0) return <>{tSync('result.both', counts)}</>;
    if (created > 0) return <>{tSync('result.created', counts)}</>;
    if (updated > 0) return <>{tSync('result.updated', counts)}</>;
    return <>{tSync('result.none', counts)}</>;
  }

  return <>{tSync(`states.${sync.state}`)}</>;
}

/**
 * Instagram publishing, as one compact card rather than the two-column "next
 * up" panel that gave an unavailable inbox the same prime space as live work.
 * Secondary by construction: tour visibility is the outcome this product
 * promises, and Instagram is one of the ways to it.
 */
export function InstagramNextCard({ ready }: { ready: boolean }) {
  const t = useTranslations('dashboard.home.next');

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-400"
          >
            <IconBrandInstagram className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900">
              {t('title')}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
              {ready ? t('readyBody') : t('notReadyBody')}
            </p>
          </div>
        </div>

        <Link href="/dashboard/planner" className="shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          <Button size="sm" variant="outline">
            {ready ? t('createPost') : t('viewCalendar')}
          </Button>
        </Link>
      </div>
    </section>
  );
}
