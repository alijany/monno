'use client';

import { DataView } from '@/ui/molecules';
import { IconInfoCircle } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useMyAgency } from '../agency.api';
import { can } from '../agency.types';
import { InviteMemberForm } from './members.component.invite';
import { MembersList } from './members.component.list';
import { useAgencyMembers } from './members.api';

/**
 * The agency's team tab. Who can act for the agency, and — for whoever may
 * manage them — how to bring a colleague in.
 *
 * What is offered comes from the API's permission list, never from comparing
 * roles here: the server decides what a role can do, and a second copy of that
 * on the client is a second place for it to be wrong.
 */
export default function MembersPage() {
  const t = useTranslations('dashboard.members');
  const { data: agencyData } = useMyAgency();
  const { data, error, isLoading, refresh } = useAgencyMembers();

  const canManage = can(agencyData?.membership, 'member:manage');
  const hasAgency = !!agencyData?.agency;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
          {t('title')}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t('intro')}</p>
      </header>

      {!hasAgency ? (
        <AgencyFirstNotice />
      ) : (
        <>
          {canManage && <InviteMemberForm onInvited={refresh} />}

          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            onRetry={refresh}
            errorMessage={t('loadError')}
          >
            <MembersList
              members={data?.items ?? []}
              canManage={canManage}
              onChanged={refresh}
            />
          </DataView>

          {/* A member who cannot invite is told who can, rather than being left
              with a screen that quietly offers them nothing. */}
          {!canManage && (
            <p className="flex items-start gap-2 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
              <IconInfoCircle className="mt-0.5 size-4.5 shrink-0 text-slate-400" />
              {t('memberNotice')}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Nothing to add people to yet — the same shape the website tab uses. */
function AgencyFirstNotice() {
  const t = useTranslations('dashboard.members');

  return (
    <p className="rounded-3xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
      {t('agencyFirst')}
    </p>
  );
}
