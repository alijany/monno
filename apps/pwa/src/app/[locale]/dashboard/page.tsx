'use client';

import { useProductCapabilities } from '@/components/product-capabilities/product-capabilities.api';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { useAuth } from '@/components/auth/auth.context.provider';
import {
  SetupChecklist,
  SetupStep,
} from '@/components/dashboard/dashboard.component.setup-checklist';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { useMyAgency } from './agency/agency.api';
import { agencyStatusTone, can } from './agency/agency.types';
import { useInstagramConnection } from './agency/instagram/instagram.api';
import { BookingsCard } from './dashboard.component.bookings';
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
 * Identity and setup follow, because they are the means to that
 * outcome rather than the outcome itself.
 *
 * The one exception to that order is a booking waiting on the agency: it has
 * a deadline (a paid one is refunded when it passes), so while one exists the
 * bookings card sits above the overview.
 *
 * Tour listing does not depend on Instagram and manual entry does not depend on
 * a website: nothing on this screen may imply either connection gates the
 * other.
 */
export default function DashboardPage() {
  const t = useTranslations('dashboard.home');
  const tStatus = useTranslations('dashboard.agencyStatus');
  const agencyQuery = useMyAgency();
  const { instagramAvailable } = useProductCapabilities();
  const connectionQuery = useInstagramConnection();
  const { user } = useAuth();

  const agency = agencyQuery.data?.agency ?? null;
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
  ];

  const isReady = agencyQuery.data !== undefined;
  const isSetupComplete = steps.every((step) => step.done);

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow overflow-auto pb-2">
          {/*
            Agency setup only. The overview is a separate read
            with its own `DataView` inside the card below, so a failure there
            cannot take this content down with it.
          */}
          <DataView
            data={isReady || undefined}
            error={agencyQuery.error}
            isLoading={agencyQuery.isLoading}
            onRetry={agencyQuery.refresh}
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
              remaining panels; complete, it folds to a line.
            */}
            {isSetupComplete ? (
              <>
                {/*
                  The product's outcome, directly under the header. Withheld before
                  an agency exists: that journey has one job — register — and the
                  checklist below owns it.
                */
                  agency && (
                    <>
                      {/* A booking waiting on the agency outranks the
                          overview: it has a deadline. */}
                      <BookingsCard placement="urgent" />
                      <TourOverviewCard
                        agency={agency}
                        canWrite={canWriteTours}
                        onWebsiteChanged={agencyQuery.refresh}
                      />
                      <BookingsCard placement="summary" />
                    </>
                  )}
                {instagramAvailable && <InstagramNextCard ready={isConnected} />}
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
                    <>
                      {/* A booking waiting on the agency outranks the
                          overview: it has a deadline. */}
                      <BookingsCard placement="urgent" />
                      <TourOverviewCard
                        agency={agency}
                        canWrite={canWriteTours}
                        onWebsiteChanged={agencyQuery.refresh}
                      />
                      <BookingsCard placement="summary" />
                    </>
                  )}
                {instagramAvailable && <InstagramNextCard ready={isConnected} />}
              </>
            )}

          </DataView>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
