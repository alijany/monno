'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { useAuth } from '@/components/auth/auth.context.provider';
import {
  SetupChecklist,
  SetupStep,
} from '@/components/dashboard/dashboard.component.setup-checklist';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { IconAlertTriangle, IconBrandInstagram } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useMyAgency } from './agency/agency.api';
import { agencyStatusTone, can } from './agency/agency.types';
import { useInstagramConnection } from './agency/instagram/instagram.api';
import { InstagramAccount } from './agency/instagram/instagram.types';
import {
  InstagramNextCard,
  TourOverviewCard,
} from './dashboard.component.tour-overview';

/**
 * The agency's front door (E4-1, E4-4).
 *
 * Its first question is the outcome the product promises: **are my tours
 * visible to travelers, and what do I do next?** That is why the tour overview
 * sits directly under the header and carries the page's only primary action.
 * Identity, setup and Instagram follow, because they are the means to that
 * outcome rather than the outcome itself.
 *
 * Tour listing does not depend on Instagram and manual entry does not depend on
 * a website: nothing on this screen may imply either connection gates the
 * other.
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
  // By permission string, never by role: the API owns those rules, and a second
  // copy here is a second place for them to be wrong.
  const canWriteTours = can(agencyQuery.data?.membership, 'tour:write');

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
          {/*
            Identity, setup and Instagram only. The overview is a separate read
            with its own `DataView` inside the card below, so a failure there
            cannot take this content down with it.
          */}
          <DataView
            data={isReady || undefined}
            error={agencyQuery.error || connectionQuery.error}
            isLoading={agencyQuery.isLoading || connectionQuery.isLoading}
            onRetry={() => {
              agencyQuery.refresh();
              connectionQuery.refresh();
            }}
            errorMessage={t('loadError')}
            className="space-y-4"
          >
            <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                    {agency
                      ? agency.name
                      : user?.firstName
                        ? t('welcomeNamed', { name: user.firstName })
                        : t('welcome')}
                  </h1>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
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
                <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-500">
                  {tStatus(`${agency.status}.hint`)}
                </p>
              )}
            </header>

            {/*
              Setup keeps its E4-11 collapse: mid-setup the checklist leads the
              remaining panels; complete, it folds to a line and the Instagram
              card takes its place. Both are secondary to the card above.
            */}
            {isSetupComplete ? (
              <>
                {/*
                  The product's outcome, directly under the header. Withheld before
                  an agency exists: that journey has one job — register — and the
                  checklist below owns it.
                */
                  agency && (
                    <TourOverviewCard
                      agency={agency}
                      canWrite={canWriteTours}
                      onWebsiteChanged={agencyQuery.refresh}
                    />
                  )}
                <InstagramNextCard ready={isConnected} />
                <SetupChecklist steps={steps} secondaryActions={!!agency} />
              </>
            ) : (
              <>
                <SetupChecklist steps={steps} secondaryActions={!!agency} />
                {/*
                  The product's outcome, directly under the header. Withheld before
                  an agency exists: that journey has one job — register — and the
                  checklist below owns it.
                */
                  agency && (
                    <TourOverviewCard
                      agency={agency}
                      canWrite={canWriteTours}
                      onWebsiteChanged={agencyQuery.refresh}
                    />
                  )}
                <InstagramNextCard ready={isConnected} />
              </>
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
        <IconBrandInstagram aria-hidden className="size-4 text-slate-400" />
        <span dir="ltr" className="font-medium">
          @{account.username}
        </span>
      </span>

      {needsAttention && (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
          <IconAlertTriangle aria-hidden className="size-3.5" />
          {account.status === 'expired'
            ? t('expired')
            : t('reconnect')}
        </span>
      )}
    </div>
  );
}
