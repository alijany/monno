'use client';

import { useAuth } from '@/components/auth/auth.context.provider';
import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconArrowRight,
  IconEdit,
  IconLock,
  IconMessageCheck,
  IconPlaneDeparture,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { useMyAgency } from '../../agency/agency.api';
import { can } from '../../agency/agency.types';
import { useLead, useLeadOptions } from '../leads.api';
import { LeadActivityList } from '../leads.component.activity';
import { LeadResponsibilityPanel } from '../leads.component.assign';
import { useLeadTime } from '../leads.component.follow-up';
import { LeadFormModal } from '../leads.component.form-modal';
import {
  ClosedLeadBanner,
  LeadOutcomeModal,
} from '../leads.component.lifecycle';
import {
  NextActionModal,
  NextActionPanel,
} from '../leads.component.next-action';
import { RespondModal } from '../leads.component.respond-modal';
import {
  TourReference,
  TourReferenceSheet,
  useWideReference,
} from '../leads.component.tour-reference';
import {
  INITIAL_TOUR_REFERENCE,
  TourReferenceState,
} from '../leads.tour.types';
import { LeadDetail } from '../leads.types';

type LeadModal = 'edit' | 'respond' | 'nextAction' | 'close' | 'correct';

/**
 * One lead: what to do next, who is responsible, what the team knows, and
 * everything that has happened to it. "I responded" records contact made
 * elsewhere and a next action is internal work — neither sends anything.
 */
export default function LeadDetailPage() {
  const t = useTranslations('dashboard.leads.detail');
  const tLifecycle = useTranslations('dashboard.leads.lifecycle');
  const time = useLeadTime();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const validId = Number.isInteger(id) && id > 0 ? id : undefined;

  const { data: lead, error, isLoading, refresh, mutate } = useLead(validId);
  const { data: agency } = useMyAgency();
  const canWrite = can(agency?.membership, 'lead:write');
  const options = useLeadOptions(!!agency?.membership);
  const [modal, setModal] = useState<LeadModal | null>(null);
  // Bumped per opening so each modal mounts fresh from the current lead.
  const [modalKey, setModalKey] = useState(0);
  const open = (next: LeadModal) => () => {
    setModalKey((current) => current + 1);
    setModal(next);
  };
  const closeModal = () => setModal(null);

  // Tour reference: transient, scoped to this agency and this lead. Opening
  // another lead or switching agency starts from search again; nothing is
  // stored beyond the page.
  const { selectedAgencyId } = useAuth();
  const tTour = useTranslations('dashboard.leads.tourReference');
  const scope = `${selectedAgencyId}:${validId}`;
  const [reference, setReference] = useState<{
    scope: string;
    open: boolean;
    state: TourReferenceState;
  }>({ scope, open: false, state: INITIAL_TOUR_REFERENCE });
  const current =
    reference.scope === scope
      ? reference
      : { scope, open: false, state: INITIAL_TOUR_REFERENCE };
  const isWide = useWideReference();
  const paneOpen = current.open && isWide;
  const referenceTrigger = useRef<HTMLButtonElement>(null);
  const setReferenceState = (state: TourReferenceState) =>
    setReference({ ...current, state });
  const openReference = () => setReference({ ...current, open: true });
  const closeReference = () => {
    setReference({ ...current, open: false });
    // The sheet's dialog restores focus itself; the side pane does it here.
    if (isWide) referenceTrigger.current?.focus();
  };

  // Every command answers with the fresh detail, so the page shows it at once.
  const apply = (updated: LeadDetail) => {
    mutate(updated, { revalidate: false });
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <Link
            href="/dashboard/leads"
            className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-lg px-2 text-[13px] font-medium text-slate-600 transition-colors duration-200 ease-out hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconArrowRight className="size-4 ltr:rotate-180" aria-hidden />
            {t('back')}
          </Link>

          <DataView
            data={lead}
            error={error ?? (validId ? undefined : new Error('invalid'))}
            isLoading={isLoading}
            onRetry={refresh}
            errorMessage={t('loadError')}
            className="flex flex-col gap-4"
          >
            {lead && (
              <>
                <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h1 className="break-words text-xl font-bold text-slate-900 lg:text-2xl">
                        {lead.title}
                      </h1>
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-slate-500">
                        {lead.sourceLabel && (
                          <>
                            <span className="font-medium text-slate-700">
                              {lead.sourceLabel}
                            </span>
                            <span aria-hidden>·</span>
                          </>
                        )}
                        {lead.sourceRequest ? (
                          <Link
                            href={`/dashboard/leads/requests/${lead.sourceRequest.id}`}
                            className="font-medium text-primary-700 underline decoration-primary-200 underline-offset-4"
                          >
                            {t('capturedFromRequest')}
                          </Link>
                        ) : (
                          <span>{t('capturedManually')}</span>
                        )}
                        <span aria-hidden>·</span>
                        <time dateTime={lead.createdAt}>
                          {t('createdAt', { date: time.date(lead.createdAt) })}
                        </time>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                    {canWrite && (
                      <>
                        <Button
                          onClick={open('respond')}
                          className="gap-1.5"
                        >
                          <IconMessageCheck className="size-4" aria-hidden />
                          {t('respond')}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={open('edit')}
                          className="gap-1.5"
                        >
                          <IconEdit className="size-4" aria-hidden />
                          {t('edit')}
                        </Button>
                        {lead.status === 'open' && (
                          <Button
                            variant="outline"
                            onClick={open('close')}
                            className="gap-1.5"
                          >
                            <IconLock className="size-4" aria-hidden />
                            {tLifecycle('close')}
                          </Button>
                        )}
                      </>
                    )}
                      {/* Reading tours needs no write capability, and closed
                          leads keep it: older enquiries get asked about too. */}
                      <Button
                        ref={referenceTrigger}
                        variant="outline"
                        onClick={openReference}
                        aria-expanded={current.open}
                        className="gap-1.5"
                      >
                        <IconPlaneDeparture className="size-4" aria-hidden />
                        {tTour('open')}
                      </Button>
                      {/* Request context, not a selection: the tour the
                          traveler asked about, re-read through the scoped
                          detail each time it opens. */}
                      {lead.sourceRequest?.tourId && (
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setReference({
                              ...current,
                              open: true,
                              state: {
                                ...current.state,
                                tourId: lead.sourceRequest!.tourId,
                              },
                            })
                          }
                          className="gap-1.5 text-primary-700"
                        >
                          {tTour('requestTour')}
                        </Button>
                      )}
                    </div>
                  </div>
                </header>

                {lead.status === 'closed' && (
                  <ClosedLeadBanner
                    key={lead.closedAt}
                    lead={lead}
                    canWrite={canWrite}
                    onCorrect={open('correct')}
                    onChanged={apply}
                  />
                )}

                {/* Next action and responsibility come first on a phone — they
                    are what the reader acts on — then information and the long
                    history. On a wide screen they share their own column. */}
                {/* With the tour reference open on a wide screen, the lead's
                    decision context (next action, owner, contact) narrows to
                    the start column and the reference takes the rest; only
                    classes change, so nothing in the lead remounts. */}
                <div
                  className={cn(
                    'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]',
                    paneOpen && 'xl:grid-cols-[320px_minmax(0,1fr)]',
                  )}
                >
                  <div
                    className={cn(
                      'flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1',
                      paneOpen && 'xl:col-start-1 xl:row-span-1',
                    )}
                  >
                    <NextActionPanel
                      lead={lead}
                      canWrite={canWrite}
                      onPlan={open('nextAction')}
                      onChanged={apply}
                    />
                    <LeadResponsibilityPanel
                      key={lead.owner?.userId ?? 'unassigned'}
                      lead={lead}
                      assignees={options.data?.assignees ?? []}
                      canWrite={canWrite}
                      onChanged={apply}
                    />
                  </div>
                  <div
                    className={cn(
                      'min-w-0 lg:col-start-1 lg:row-start-1',
                      paneOpen && 'xl:row-start-2',
                    )}
                  >
                    <LeadInformation
                      lead={lead}
                      canWrite={canWrite}
                      onEdit={open('edit')}
                    />
                  </div>
                  <section
                    className={cn(
                      'min-w-0 rounded-2xl border border-line bg-white p-4 lg:col-start-1 lg:row-start-2 lg:p-5',
                      paneOpen && 'xl:hidden',
                    )}
                  >
                    <h2 className="mb-4 text-[15px] font-bold text-slate-900">
                      {t('activity')}
                    </h2>
                    <LeadActivityList activities={lead.activities} />
                  </section>
                  {paneOpen && (
                    <div className="sticky top-0 flex max-h-[calc(100vh-8rem)] flex-col overflow-hidden rounded-2xl border border-line bg-white xl:col-start-2 xl:row-span-3 xl:row-start-1">
                      <TourReference
                        state={current.state}
                        onChange={setReferenceState}
                        onClose={closeReference}
                      />
                    </div>
                  )}
                </div>

                <TourReferenceSheet
                  isOpen={current.open && !isWide}
                  onClose={closeReference}
                  state={current.state}
                  onChange={setReferenceState}
                />

                <LeadFormModal
                  key={`edit-${modalKey}`}
                  isOpen={modal === 'edit'}
                  lead={lead}
                  options={options.data}
                  onClose={closeModal}
                  onSaved={(updated) => {
                    apply(updated);
                    options.refresh();
                  }}
                />
                <RespondModal
                  key={`respond-${modalKey}`}
                  isOpen={modal === 'respond'}
                  leadId={lead.id}
                  onClose={closeModal}
                  onRecorded={apply}
                />
                <NextActionModal
                  key={`next-${modalKey}`}
                  isOpen={modal === 'nextAction'}
                  lead={lead}
                  onClose={closeModal}
                  onSaved={apply}
                />
                <LeadOutcomeModal
                  key={`outcome-${modalKey}`}
                  isOpen={modal === 'close' || modal === 'correct'}
                  mode={modal === 'correct' ? 'correct' : 'close'}
                  lead={lead}
                  outcomeLabels={options.data?.outcomeLabels ?? []}
                  onClose={closeModal}
                  onSaved={(updated) => {
                    apply(updated);
                    options.refresh();
                  }}
                />
              </>
            )}
          </DataView>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function LeadInformation({
  lead,
  canWrite,
  onEdit,
}: {
  lead: LeadDetail;
  canWrite: boolean;
  onEdit: () => void;
}) {
  const t = useTranslations('dashboard.leads');

  const facts: { key: string; label: string; value: string }[] = [
    ...(lead.contactName
      ? [{ key: 'contactName', label: t('form.contactName'), value: lead.contactName }]
      : []),
    ...(lead.contactDetails
      ? [
          {
            key: 'contactDetails',
            label: t('form.contactDetails'),
            value: lead.contactDetails,
          },
        ]
      : []),
    ...lead.entries.map((entry) => ({
      key: entry.id,
      label: entry.label,
      value: entry.value,
    })),
  ];
  const isEmpty = !facts.length && !lead.notes;

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <h2 className="text-[15px] font-bold text-slate-900">
        {t('detail.information')}
      </h2>

      {isEmpty ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="text-sm text-slate-500">{t('detail.noInformation')}</p>
          {canWrite && (
            <Button variant="ghost" size="sm" onClick={onEdit}>
              {t('detail.addInformation')}
            </Button>
          )}
        </div>
      ) : (
        <>
          {!!facts.length && (
            <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {facts.map((fact) => (
                <div key={fact.key} className="min-w-0">
                  <dt className="text-[12px] text-slate-500">
                    <bdi>{fact.label}</bdi>
                  </dt>
                  <dd className="break-words text-sm text-slate-800">
                    <bdi>{fact.value || '—'}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {lead.notes && (
            <div className="mt-4">
              <p className="text-[12px] text-slate-500">{t('form.notes')}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                {lead.notes}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
