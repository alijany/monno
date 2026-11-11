'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconArrowRight,
  IconCheck,
  IconExternalLink,
  IconPhone,
  IconPlaneDeparture,
  IconRotateClockwise,
  IconX,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useMyAgency } from '../../../agency/agency.api';
import { can } from '../../../agency/agency.types';
import { useLeadOptions } from '../../leads.api';
import { useLeadTime } from '../../leads.component.follow-up';
import { LeadFormModal } from '../../leads.component.form-modal';
import { RejectRequestModal } from '../../leads.component.reject-modal';
import { TourReferenceSheet } from '../../leads.component.tour-reference';
import {
  useRestoreTravelerRequest,
  useTravelerRequest,
} from '../../leads.requests.api';
import {
  TravelerRequestDetail,
  travelerRequestTone,
} from '../../leads.requests.types';
import {
  INITIAL_TOUR_REFERENCE,
  TourReferenceState,
} from '../../leads.tour.types';

/**
 * One incoming traveler request. Accepting turns it into exactly one lead;
 * rejecting keeps it as received evidence and can be undone. Neither contacts
 * the traveler — staff call or message them themselves.
 */
export default function TravelerRequestPage() {
  const t = useTranslations('dashboard.leads.requests');
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const validId = Number.isInteger(id) && id > 0 ? id : undefined;
  const { data, error, isLoading, refresh, mutate } = useTravelerRequest(validId);
  const { data: agency } = useMyAgency();
  const suspended = agency?.agency?.status === 'suspended';
  const canWrite = can(agency?.membership, 'lead:write') && !suspended;

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <Link
            href="/dashboard/leads/requests"
            className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-lg px-2 text-[13px] font-medium text-slate-600 transition-colors duration-200 ease-out hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconArrowRight className="size-4 ltr:rotate-180" aria-hidden />
            {t('back')}
          </Link>
          <DataView
            data={data}
            error={error ?? (validId ? undefined : new Error('invalid'))}
            isLoading={isLoading}
            onRetry={refresh}
            errorMessage={t('detailLoadError')}
            className="flex flex-col gap-4"
          >
            {data && (
              <RequestBody
                request={data}
                canWrite={canWrite}
                suspended={suspended}
                onChanged={(next) => mutate(next, { revalidate: false })}
              />
            )}
          </DataView>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function RequestBody({
  request,
  canWrite,
  suspended,
  onChanged,
}: {
  request: TravelerRequestDetail;
  canWrite: boolean;
  suspended: boolean;
  onChanged: (next: TravelerRequestDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.requests');
  const tTour = useTranslations('dashboard.leads.tourReference');
  const time = useLeadTime();
  const router = useRouter();
  const errorMessage = useApiErrorMessage();
  const options = useLeadOptions(canWrite);
  const restore = useRestoreTravelerRequest(request.id);
  const [modal, setModal] = useState<'accept' | 'reject' | null>(null);
  const [modalKey, setModalKey] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reference, setReference] = useState<{
    open: boolean;
    state: TourReferenceState;
  }>({ open: false, state: INITIAL_TOUR_REFERENCE });

  const open = (next: 'accept' | 'reject') => {
    setActionError(null);
    setModalKey((current) => current + 1);
    setModal(next);
  };

  const onRestore = async () => {
    setActionError(null);
    try {
      onChanged(await restore.submit({}));
      toast.success(t('restored'));
    } catch (cause) {
      setActionError(errorMessage(cause, t('actionFailed')));
    }
  };

  const who = request.contactName || request.phone;

  return (
    <>
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words text-xl font-bold text-slate-900 lg:text-2xl">
                <bdi>{who}</bdi>
              </h1>
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                  travelerRequestTone[request.status],
                )}
              >
                {t(`status.${request.status}`)}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-slate-500">
              <time dateTime={request.submittedAt}>
                {t('receivedAt', { date: time.date(request.submittedAt) })}
              </time>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {canWrite && request.status === 'pending' && (
              <>
                <Button onClick={() => open('accept')} className="gap-1.5">
                  <IconCheck className="size-4" aria-hidden />
                  {t('accept')}
                </Button>
                <Button variant="outline" onClick={() => open('reject')} className="gap-1.5">
                  <IconX className="size-4" aria-hidden />
                  {t('reject')}
                </Button>
              </>
            )}
            {canWrite && request.status === 'rejected' && (
              <Button
                variant="outline"
                onClick={onRestore}
                disabled={restore.isLoading}
                className="gap-1.5"
              >
                <IconRotateClockwise className="size-4" aria-hidden />
                {restore.isLoading ? t('restoring') : t('restore')}
              </Button>
            )}
            {request.status === 'accepted' && request.leadId && (
              <Link href={`/dashboard/leads/${request.leadId}`}>
                <Button className="gap-1.5">{t('openLead')}</Button>
              </Link>
            )}
          </div>
        </div>

        {actionError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {actionError}
          </p>
        )}
        {suspended && (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800 ring-1 ring-amber-100">
            {t('suspended')}
          </p>
        )}
        {request.status === 'pending' && canWrite && (
          <p className="mt-3 text-[12px] leading-5 text-slate-500">{t('acceptMeaning')}</p>
        )}
      </header>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h2 className="font-semibold text-slate-900">{t('contact')}</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] text-slate-500">{t('phone')}</dt>
                <dd className="mt-0.5">
                  <a
                    href={`tel:${request.phone}`}
                    dir="ltr"
                    className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <IconPhone className="size-4" aria-hidden />
                    {request.phone}
                  </a>
                  <p className="text-[11px] text-slate-500">{t('phoneUnverified')}</p>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">{t('name')}</dt>
                <dd dir="auto" className="mt-0.5 text-start text-slate-700">
                  {request.contactName ?? t('notGiven')}
                </dd>
              </div>
            </dl>
            <h3 className="mt-4 text-[13px] font-semibold text-slate-700">{t('message')}</h3>
            <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-start text-sm leading-7 text-slate-700">
              {request.message ?? t('noMessage')}
            </p>
            <p className="mt-4 border-t border-line pt-3 text-[12px] leading-5 text-slate-500">
              {t('consent', { date: time.date(request.consentAt) })}
            </p>
          </div>

          {request.status === 'rejected' && (
            <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
              <h2 className="font-semibold text-slate-900">{t('rejection')}</h2>
              <p className="mt-2 text-sm text-slate-700">
                {request.rejectReason && t(`reasons.${request.rejectReason}`)}
              </p>
              {request.rejectNote && (
                <p dir="auto" className="mt-1 whitespace-pre-wrap text-start text-sm text-slate-600">
                  {request.rejectNote}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h2 className="font-semibold text-slate-900">{t('tour')}</h2>
            <p dir="auto" className="mt-2 text-start text-sm font-medium text-slate-800">
              {request.tour.title ?? t('tourUnknown')}
            </p>
            {!request.tour.publiclyListed && (
              <p className="mt-1 text-[12px] text-amber-700">
                {request.tour.id ? t('tourNotListed') : t('tourDeleted')}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {request.tour.id && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() =>
                    setReference({
                      open: true,
                      state: { ...INITIAL_TOUR_REFERENCE, tourId: request.tour.id },
                    })
                  }
                >
                  <IconPlaneDeparture className="size-4" aria-hidden />
                  {tTour('open')}
                </Button>
              )}
              {request.tour.id && request.tour.publiclyListed && (
                <Link
                  href={`/tours/${request.tour.id}`}
                  target="_blank"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <IconExternalLink className="size-4" aria-hidden />
                  {t('publicPage')}
                </Link>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h2 className="font-semibold text-slate-900">{t('history')}</h2>
            <ol className="mt-3 flex flex-col gap-2 text-[13px] text-slate-700">
              {request.transitions.map((transition, index) => (
                <li key={index} className="flex flex-wrap justify-between gap-x-3">
                  <span>
                    {t(`transitions.${transition.kind}`, {
                      actor: transition.actor ?? '',
                      reason: transition.reason ? t(`reasons.${transition.reason}`) : '',
                    })}
                  </span>
                  <time dateTime={transition.at} className="text-[12px] text-slate-500">
                    {time.date(transition.at)}
                  </time>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {modal === 'accept' && (
        <LeadFormModal
          key={modalKey}
          isOpen
          fromRequest={request}
          options={options.data}
          onClose={() => setModal(null)}
          onSaved={(lead) => router.push(`/dashboard/leads/${lead.id}`)}
        />
      )}
      {modal === 'reject' && (
        <RejectRequestModal
          key={modalKey}
          request={request}
          onClose={() => setModal(null)}
          onRejected={(next) => {
            onChanged(next);
            setModal(null);
          }}
        />
      )}
      <TourReferenceSheet
        isOpen={reference.open}
        onClose={() => setReference({ ...reference, open: false })}
        state={reference.state}
        onChange={(state) => setReference({ ...reference, state })}
      />
    </>
  );
}
