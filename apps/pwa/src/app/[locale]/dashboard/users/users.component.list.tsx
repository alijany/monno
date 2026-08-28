'use client';

import { Button } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconBuildingStore,
  IconShieldCheck,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useRemovePlatformAccess } from './users.api';
import {
  InvitationStatus,
  PlatformAccess,
  User,
} from './users.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

export function UsersList({
  users,
  onChanged,
}: {
  users: User[];
  onChanged: () => void;
}) {
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200/70 bg-white">
      {users.map((user) => (
        <UserRow key={user.id} user={user} onChanged={onChanged} />
      ))}
    </ul>
  );
}

function UserRow({ user, onChanged }: { user: User; onChanged: () => void }) {
  const t = useTranslations('dashboard.users');
  const format = useFormatter();

  return (
    <li className="p-4 lg:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <IconUser className="size-5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-slate-900">
              {user.name || t('unknownName')}
            </h2>
            {user.isSelf && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                {t('you')}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate-500">
            <span dir="ltr">
              {user.phone || user.email || t('unknownPhone')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t('joined', {
                date: format.dateTime(new Date(user.createdAt), {
                  dateStyle: 'medium',
                }),
              })}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4">
        <section aria-label={t('platformAccess')}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('platformAccess')}
          </h3>
          {user.platformRoles.length ? (
            <div className="space-y-2">
              {user.platformRoles.map((access) => (
                <PlatformAccessRow
                  key={access.id}
                  access={access}
                  isSelf={user.isSelf}
                  userName={
                    user.name || user.phone || user.email || t('unknownName')
                  }
                  onChanged={onChanged}
                />
              ))}
            </div>
          ) : (
            <p className="rounded-2xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
              {t('noPlatformAccess')}
            </p>
          )}
        </section>

        <section aria-label={t('agencyMemberships')}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('agencyMemberships')}
          </h3>
          {user.agencyMemberships.length ? (
            <div className="space-y-2">
              {user.agencyMemberships.map((membership) => (
                <div
                  key={membership.id}
                  className="flex items-start gap-2 rounded-2xl bg-slate-50 px-3 py-2.5"
                >
                  <IconBuildingStore className="mt-0.5 size-4 shrink-0 text-slate-400" />
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium text-slate-700">
                      {membership.agencyName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t(`roles.${membership.role}`)} ·{' '}
                      {t(`statuses.${membership.status}`)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-2xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
              {t('noAgencyMemberships')}
            </p>
          )}
        </section>
      </div>
    </li>
  );
}

function PlatformAccessRow({
  access,
  isSelf,
  userName,
  onChanged,
}: {
  access: PlatformAccess;
  isSelf: boolean;
  userName: string;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.users');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { submit: remove, isLoading } = useRemovePlatformAccess(access.id);
  const isActive = access.status === InvitationStatus.ACCEPTED;
  const isOwnAdmin = isSelf && access.role === 'admin';

  const handleRemove = async () => {
    try {
      await remove();
      setConfirmOpen(false);
      onChanged();
      toast.success(t(isActive ? 'actions.revoked' : 'actions.cancelled'));
    } catch (error) {
      setConfirmOpen(false);
      toast.error(errorMessage(error, t('actions.failed')));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-100 px-3 py-2.5">
      <IconShieldCheck className="size-4 shrink-0 text-slate-400" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-800">
            {t(`roles.${access.role}`)}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}
          >
            {t(`statuses.${access.status}`)}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          {t('granted', {
            date: format.dateTime(new Date(access.grantedAt), {
              dateStyle: 'medium',
            }),
          })}
        </p>
      </div>

      {isOwnAdmin ? (
        <span className="text-xs text-slate-400">{t('actions.selfProtected')}</span>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5 text-red-600"
          disabled={isLoading}
          onClick={() => setConfirmOpen(true)}
        >
          <IconTrash className="size-4" />
          {t(isActive ? 'actions.revoke' : 'actions.cancel')}
        </Button>
      )}

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleRemove}
        title={t(isActive ? 'actions.revokeTitle' : 'actions.cancelTitle')}
        message={t(
          isActive ? 'actions.revokeMessage' : 'actions.cancelMessage',
          { name: userName, role: t(`roles.${access.role}`) },
        )}
        confirmButtonText={t(isActive ? 'actions.revoke' : 'actions.cancel')}
        cancelButtonText={t('form.cancel')}
      />
    </div>
  );
}
