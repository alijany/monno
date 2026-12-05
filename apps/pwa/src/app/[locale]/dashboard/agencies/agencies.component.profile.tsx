'use client';

import { ManagerEditButton } from '@/components/manager/manager.component.edit';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBrandInstagram,
  IconCalendar,
  IconCertificate,
  IconMail,
  IconPhone,
  IconUser,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { isPending, memberIdentity } from '../agency/members/members.types';
import { websiteSyncTone } from '../dashboard.types';
import { ChangeManagerButton } from './agencies.component.change-manager';
import { DetailPanel, Field, StateChip } from './agencies.component.parts';
import { AgencyAdminDetail } from './agencies.types';

/**
 * Who this agency is: the identity facts an operator checks before deciding,
 * and the internal note nobody outside staff sees.
 */
export function AgencyDetailsPanel({ detail }: { detail: AgencyAdminDetail }) {
  const t = useTranslations('dashboard.agencies');
  const format = useFormatter();
  const { agency } = detail;

  return (
    <DetailPanel title={t('detail.sections.details')}>
      <div className="space-y-2.5">
        <Field
          icon={<IconPhone className="size-4" />}
          label={t('detail.phone')}
          value={agency.phone}
          dir="ltr"
        />
        <Field
          icon={<IconCertificate className="size-4" />}
          label={t('detail.license')}
          value={agency.licenseNumber}
        />
        <Field
          icon={<IconCalendar className="size-4" />}
          label={t('detail.registeredAt')}
          value={format.dateTime(new Date(agency.createdAt), 'long')}
        />
      </div>
      {agency.notes && (
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] leading-6 text-slate-600">
          {t('detail.internalNote', { note: agency.notes })}
        </p>
      )}
    </DetailPanel>
  );
}

/**
 * Who manages the agency, with two separate acts: correct the person's name,
 * phone or email (their *account*), or change who the manager is (the
 * *membership*). Both are offered only here — beside the facts they change —
 * and never from the list.
 *
 * A staff account as manager means staff onboarded the agency themselves.
 * Editing it would rename the staff sign-in, so only the handover is offered.
 */
export function AgencyManagerPanel({
  detail,
  onSaved,
}: {
  detail: AgencyAdminDetail;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.agencies');
  const account = detail.ownerAccount;
  const name = [account?.firstName, account?.lastName].filter(Boolean).join(' ');

  return (
    <DetailPanel
      title={t('detail.sections.manager')}
      action={
        <div className="flex flex-wrap gap-2">
          {account && !detail.ownerIsStaff && (
            <ManagerEditButton
              account={account}
              endpoint={`/agencies/${detail.agency.id}/owner`}
              onSaved={onSaved}
            />
          )}
          <ChangeManagerButton detail={detail} onSaved={onSaved} />
        </div>
      }
    >
      {account ? (
        <div className="space-y-2.5">
          {detail.ownerIsStaff && (
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-6 text-amber-800">
              {t('detail.staffManagerHint')}
            </p>
          )}
          <Field
            icon={<IconUser className="size-4" />}
            label={t('detail.managerName')}
            value={name}
          />
          <Field
            icon={<IconPhone className="size-4" />}
            label={t('detail.managerPhone')}
            value={account.phone}
            dir="ltr"
          />
          <Field
            icon={<IconMail className="size-4" />}
            label={t('detail.managerEmail')}
            value={account.email}
            dir="ltr"
          />
        </div>
      ) : (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-6 text-slate-500">
          {t('list.noOwner')}
        </p>
      )}
    </DetailPanel>
  );
}

/** Everyone attached to the agency, pending invitations marked as such. */
export function AgencyMembersPanel({ detail }: { detail: AgencyAdminDetail }) {
  const t = useTranslations('dashboard.agencies');
  const tRoles = useTranslations('dashboard.roles');
  const format = useFormatter();

  return (
    <DetailPanel title={t('detail.sections.members')}>
      {detail.members.length ? (
        <ul className="divide-y divide-line">
          {detail.members.map((member) => (
            <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-800">
                  {member.name ?? (
                    <span dir="ltr">{memberIdentity(member)}</span>
                  )}
                </p>
                <p className="text-[12px] text-slate-500">
                  {member.name && memberIdentity(member) && (
                    <>
                      <span dir="ltr">{memberIdentity(member)}</span>
                      <span aria-hidden> · </span>
                    </>
                  )}
                  {t('detail.members.joined', {
                    date: format.dateTime(new Date(member.joinedAt), 'long'),
                  })}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                  {tRoles(member.role)}
                </span>
                {isPending(member) && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-100">
                    {t('detail.members.invited')}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-6 text-slate-500">
          {t('detail.members.empty')}
        </p>
      )}
    </DetailPanel>
  );
}

const TOUR_COUNTS = [
  'readyForListing',
  'publiclyListed',
  'needsAttention',
  'fromWebsite',
  'manual',
] as const;

/**
 * What the agency holds, in the numbers it sees on its own dashboard, plus how
 * reading its website currently stands — with the way into the crawl history.
 */
export function AgencyToursPanel({ detail }: { detail: AgencyAdminDetail }) {
  const t = useTranslations('dashboard.agencies');
  const tSync = useTranslations('dashboard.home.sync');
  const format = useFormatter();
  const { tours, websiteSync, agency } = detail;

  return (
    <DetailPanel
      title={t('detail.sections.tours')}
      subtitle={
        agency.status !== 'active' ? t('detail.tours.notListedHint') : undefined
      }
    >
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
        {TOUR_COUNTS.map((key) => (
          <div key={key} className="rounded-xl bg-slate-50 px-3 py-2.5">
            <dt className="text-[11px] text-slate-500">
              {t(`detail.tours.${key}`)}
            </dt>
            <dd className="mt-0.5 text-lg font-bold text-slate-800">
              {format.number(tours[key])}
            </dd>
          </div>
        ))}
      </dl>

      {websiteSync && (
        <div className="space-y-1.5 border-t border-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-medium text-slate-700">
                {t('detail.sync.label')}
              </span>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                  websiteSyncTone[websiteSync.state],
                )}
              >
                {tSync(`labels.${websiteSync.state}`)}
              </span>
            </div>
            {agency.website?.linked && (
              <Link
                href={`/dashboard/crawler/agencies/${agency.id}`}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-primary-700 hover:underline"
              >
                {t('detail.sync.openMonitor')}
                <IconArrowLeft aria-hidden className="size-3.5 ltr:hidden" />
                <IconArrowRight aria-hidden className="size-3.5 rtl:hidden" />
              </Link>
            )}
          </div>
          <p className="text-[12px] text-slate-500">
            {websiteSync.lastSuccessfulAt
              ? t('detail.sync.lastSuccessful', {
                  date: format.dateTime(
                    new Date(websiteSync.lastSuccessfulAt),
                    'stamp',
                  ),
                })
              : t('detail.sync.neverSucceeded')}
          </p>
        </div>
      )}
    </DetailPanel>
  );
}

export function AgencyInstagramPanel({ detail }: { detail: AgencyAdminDetail }) {
  const t = useTranslations('dashboard.agencies');
  const { instagram } = detail.agency;

  return (
    <DetailPanel title={t('detail.sections.instagram')}>
      {instagram ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
            <IconBrandInstagram className="size-4 text-slate-400" />
            <span dir="ltr">@{instagram.username}</span>
          </span>
          <StateChip
            on={instagram.status === 'connected'}
            onLabel={t('detail.instagram.connected')}
            offLabel={t('detail.instagram.reconnect')}
          />
        </div>
      ) : (
        <p className="text-[12px] leading-6 text-slate-500">
          {t('detail.instagram.empty')}
        </p>
      )}
    </DetailPanel>
  );
}
