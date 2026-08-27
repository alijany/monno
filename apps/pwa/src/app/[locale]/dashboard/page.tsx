'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { useAuth } from '@/components/auth/auth.context.provider';
import {
  SetupChecklist,
  SetupStep,
} from '@/components/dashboard/dashboard.component.setup-checklist';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCalendarPlus,
  IconMessageDots,
  IconWorldWww,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { toast } from 'react-toastify';
import { useMyAgency } from './agency/agency.api';
import { agencyStatusTone, AgencyWebsite } from './agency/agency.types';
import { useInstagramConnection } from './agency/instagram/instagram.api';
import { InstagramAccount } from './agency/instagram/instagram.types';
import { useSetWebsiteDeclined } from './agency/website/website.api';
import { websiteState, websiteStateTone } from './agency/website/website.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

/**
 * The agency's front door (E4-1).
 *
 * It answers three questions in a fixed order — who am I here, is my Instagram
 * connected and healthy, what do I do next — because that is the order an
 * agency setting up for the first time needs them in. That ordering is the
 * information architecture, not a layout choice.
 */
export default function DashboardPage() {
  const t = useTranslations('dashboard.home');
  const tStatus = useTranslations('dashboard.agencyStatus');
  const agencyQuery = useMyAgency();
  const connectionQuery = useInstagramConnection();
  const { user } = useAuth();

  const agency = agencyQuery.data?.agency ?? null;
  const account = connectionQuery.data?.account ?? null;
  const isConnected = connectionQuery.data?.connected ?? false;

  const steps: SetupStep[] = [
    {
      id: 'agency',
      title: t('steps.agency.title'),
      description: t('steps.agency.description'),
      done: !!agency,
      href: '/dashboard/agency',
      actionLabel: agency
        ? t('steps.agency.editAction')
        : t('steps.agency.createAction'),
    },
    {
      id: 'instagram',
      title: t('steps.instagram.title'),
      description: t('steps.instagram.description'),
      done: isConnected,
      href: '/dashboard/agency/instagram',
      actionLabel: account
        ? t('steps.instagram.manageAction')
        : t('steps.instagram.connectAction'),
      detail: account ? <ConnectionDetail account={account} /> : undefined,
    },
  ];

  const isReady = agencyQuery.data !== undefined && connectionQuery.data !== undefined;
  const isSetupComplete = steps.every((step) => step.done);

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow overflow-auto pb-2">
          <DataView
            data={isReady || undefined}
            error={agencyQuery.error || connectionQuery.error}
            isLoading={agencyQuery.isLoading || connectionQuery.isLoading}
            onRetry={() => {
              agencyQuery.refresh();
              connectionQuery.refresh();
            }}
            errorMessage={t('loadError')}
            className="space-y-6"
          >
            <header className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                    {agency
                      ? agency.name
                      : user?.firstName
                        ? t('welcomeNamed', { name: user.firstName })
                        : t('welcome')}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {agency
                      ? t('agencySummary')
                      : t('setupIntro')}
                  </p>
                </div>

                {agency && (
                  <span
                    className={cn(
                      'rounded-full px-3 py-1 text-xs font-medium ring-1',
                      agencyStatusTone[agency.status],
                    )}
                  >
                    {tStatus(`${agency.status}.label`)}
                  </span>
                )}
              </div>

              {/* Why a pending agency isn't listed publicly — stated, not discovered. */}
              {agency && agency.status !== 'active' && (
                <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-500">
                  {tStatus(`${agency.status}.hint`)}
                </p>
              )}
            </header>

            {/*
              Order follows what the reader still has to do (E4-11). Mid-setup
              the checklist leads; once it's complete it collapses to a line and
              the work — the planner, the inbox — takes the top of the screen,
              because a returning agency did not come back to re-read two ticks.
            */}
            {isSetupComplete ? (
              <>
                <NextUpCard ready={isConnected} />
                <SetupChecklist steps={steps} />
              </>
            ) : (
              <>
                <SetupChecklist steps={steps} />
                <NextUpCard ready={isConnected} />
              </>
            )}

            {/*
              Not a checklist step: a website is optional and stays optional, so
              a step for it could never be ticked by an agency without one — and
              a permanently unfinishable checklist reads as a broken promise
              (docs/engine/e4-agency-shell.md §2.3). It sits beside the checklist
              because it answers a different question: how tours get listed.
            */}
            {agency && (
              <WebsiteStatusCard
                website={agency.website}
                declined={agency.websiteDeclined}
                onChanged={agencyQuery.refresh}
              />
            )}
          </DataView>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

/** The account identity, on the home screen because publishing is unforgiving. */
function ConnectionDetail({ account }: { account: InstagramAccount }) {
  const t = useTranslations('dashboard.home.steps.instagram');
  const needsAttention =
    account.status === 'expired' ||
    account.expiringSoon ||
    account.missingScopes.length > 0;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="inline-flex items-center gap-1.5 text-slate-700">
        <IconBrandInstagram className="size-4 text-slate-400" />
        <span dir="ltr" className="font-medium">
          @{account.username}
        </span>
      </span>

      {needsAttention && (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
          <IconAlertTriangle className="size-3.5" />
          {account.status === 'expired'
            ? t('expired')
            : t('reconnect')}
        </span>
      )}
    </div>
  );
}

/**
 * How the agency's tours reach the public listing (E4-8). Deliberately states
 * where things stand rather than promising a listing: submitting a site puts it
 * in a review queue, and a recipe still has to be written before a single tour
 * appears.
 *
 * Three positions, because "no website recorded" used to collapse two very
 * different ones (E4-11). An agency that hasn't answered gets an offer; one
 * that has said it has no site gets a quiet line it can undo; one with a site
 * gets its state. The offer is deliberately **not** a primary button — the
 * checklist owns the only primary on this screen, and a permanent primary the
 * agency could never satisfy was the same broken promise §2.3 keeps out of the
 * checklist itself.
 */
function WebsiteStatusCard({
  website,
  declined,
  onChanged,
}: {
  website?: AgencyWebsite;
  declined: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.home.website');
  const tState = useTranslations('dashboard.websiteStates');
  const errorMessage = useApiErrorMessage();
  const { submit: setDeclined, isLoading } = useSetWebsiteDeclined();
  // `null` rather than the `'none'` member: "no site recorded" is now one of
  // two different answers, and the chip below should render for neither.
  const state = website ? websiteState(website) : null;

  const answer = async (value: boolean) => {
    try {
      await setDeclined({ declined: value });
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, t('answerError')));
    }
  };

  // Answered "no": one muted line with a way back, not a card.
  if (!website && declined) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-3xl border border-slate-200/70 bg-white px-5 py-4 shadow-sm lg:px-6">
        <p className="flex min-w-0 items-center gap-2.5 text-sm text-slate-500">
          <IconWorldWww className="size-5 shrink-0 text-slate-300" />
          {t('declined')}
        </p>
        <button
          type="button"
          onClick={() => answer(false)}
          disabled={isLoading}
          className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50"
        >
          {t('undoDeclined')}
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              state === 'linked'
                ? 'bg-emerald-50 text-emerald-500'
                : 'bg-slate-50 text-slate-400',
            )}
          >
            <IconWorldWww className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-bold text-slate-900">{t('title')}</h2>
              {state && (
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                    websiteStateTone[state],
                  )}
                >
                  {tState(`${state}.label`)}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {website ? (
                <span dir="ltr" className="font-medium text-slate-700">
                  {website.url.replace(/^https?:\/\//, '')}
                </span>
              ) : (
                t('empty')
              )}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* The other answer, kept as quiet as it is consequential. */}
          {!website && (
            <button
              type="button"
              onClick={() => answer(true)}
              disabled={isLoading}
              className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50"
            >
              {t('noWebsite')}
            </button>
          )}
          <Link href="/dashboard/agency/website">
            <Button
              size="sm"
              variant="outline"
              className="border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              {website ? t('manage') : t('add')}
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * What this door leads to. The planner is live since E2-M5; the inbox (E2-M2)
 * is still blocked on Meta publishing the app, and saying so plainly beats a
 * dead link or a fake screen.
 */
function NextUpCard({ ready }: { ready: boolean }) {
  const t = useTranslations('dashboard.home.next');

  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
      <h2 className="font-bold text-slate-900">{t('title')}</h2>
      <p className="mt-1 text-sm text-slate-600">
        {ready ? t('readyBody') : t('notReadyBody')}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-100 p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-slate-50 text-slate-400">
            <IconCalendarPlus className="size-5" />
          </span>
          <p className="mt-3 font-semibold text-slate-800">{t('plannerTitle')}</p>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            {t('plannerBody')}
          </p>
          <Link href="/dashboard/planner" className="mt-3 inline-block">
            <Button size="sm" variant={ready ? 'primary' : 'outline'}>
              {ready ? t('createPost') : t('viewCalendar')}
            </Button>
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-100 p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="flex size-10 items-center justify-center rounded-xl bg-slate-50 text-slate-400">
              <IconMessageDots className="size-5" />
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
              {t('comingSoon')}
            </span>
          </div>
          <p className="mt-3 font-semibold text-slate-800">{t('inboxTitle')}</p>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            {t('inboxBody')}
          </p>
        </div>
      </div>
    </section>
  );
}
