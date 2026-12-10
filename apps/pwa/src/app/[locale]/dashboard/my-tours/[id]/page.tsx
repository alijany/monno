'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { DataView } from '@/ui/molecules';
import { IconArrowRight } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useMyAgency } from '../../agency/agency.api';
import { can } from '../../agency/agency.types';
import { useMyTour } from '../my-tours.api';
import { MyTourDetail } from '../my-tours.component.detail';
import {
  MyTourFormModal,
  MyTourFormStep,
} from '../my-tours.component.form-modal';
import { MyTour } from '../my-tours.types';

/** What the one tour form was opened for on this page. */
type FormIntent =
  | { kind: 'edit'; tour: MyTour; step: MyTourFormStep }
  | { kind: 'duplicate'; template: MyTour };

/**
 * One of the agency's tours (E4-4), opened from its row in «تورهای من».
 *
 * The tour handed to the form is a snapshot taken when it opens, not the live
 * SWR value: a photo upload refreshes this page mid-edit, and the form resets
 * whenever its `tour` changes — the same reason the list keeps its own copy.
 */
export default function MyTourPage() {
  const t = useTranslations('dashboard.myTours.detail');
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const isValidId = Number.isInteger(id) && id > 0;
  const { data, error, isLoading, refresh } = useMyTour(isValidId ? id : null);
  const { data: agency } = useMyAgency();
  const canWrite = can(agency?.membership, 'tour:write');
  // Opening a tour to sales partners commits the agency to commercial terms,
  // so it is the owner's capability rather than `tour:write` (E10-2).
  const canManagePartnerOffer = can(agency?.membership, 'partner-offer:write');
  const agencyActive = agency?.agency?.status === 'active';
  const [intent, setIntent] = useState<FormIntent>();
  const [formOpen, setFormOpen] = useState(false);

  const open = (next: FormIntent) => {
    setIntent(next);
    setFormOpen(true);
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-auto pb-2">
          <Link
            href="/dashboard/my-tours"
            className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-lg px-2 text-[13px] font-medium text-slate-600 transition-colors duration-200 ease-out hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconArrowRight className="size-4 ltr:rotate-180" aria-hidden />
            {t('back')}
          </Link>

          <DataView
            data={data}
            error={error}
            isLoading={isValidId && isLoading}
            onRetry={refresh}
            errorMessage={t('loadError')}
            emptyMessage={t('notFound')}
            className="flex flex-col gap-4"
          >
            {data && (
              <MyTourDetail
                tour={data.tour}
                agencyActive={agencyActive}
                canWrite={canWrite}
                canManagePartnerOffer={canManagePartnerOffer}
                onChanged={refresh}
                onEdit={(step) =>
                  open({ kind: 'edit', tour: data.tour, step })
                }
                onDuplicate={() =>
                  open({ kind: 'duplicate', template: data.tour })
                }
              />
            )}
          </DataView>
        </div>

        <MyTourFormModal
          isOpen={formOpen}
          tour={intent?.kind === 'edit' ? intent.tour : undefined}
          template={intent?.kind === 'duplicate' ? intent.template : undefined}
          initialStep={intent?.kind === 'edit' ? intent.step : 0}
          publishesImmediately={agencyActive}
          onClose={() => setFormOpen(false)}
          onSaved={refresh}
          onCreated={(tour) => router.push(`/dashboard/my-tours/${tour.id}`)}
        />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
