'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconCrown,
  IconLogout,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useRemoveMember, useTransferOwnership } from './members.api';
import { AgencyMember, isPending, memberIdentity } from './members.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

/**
 * The agency's team. One row per person, whether or not they have logged in
 * yet — an invitation that has not been claimed is shown as exactly that, so
 * "I invited them and nothing happened" has an answer on screen.
 */
export function MembersList({
  members,
  canManage,
  onChanged,
}: {
  members: AgencyMember[];
  canManage: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.members.list');

  if (!members.length) {
    return (
      <p className="rounded-3xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        {t('empty')}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200/70 bg-white">
      {members.map((member) => (
        <MemberRow
          key={member.id}
          member={member}
          canManage={canManage}
          onChanged={onChanged}
        />
      ))}
    </ul>
  );
}

function MemberRow({
  member,
  canManage,
  onChanged,
}: {
  member: AgencyMember;
  canManage: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.members.list');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const [confirm, setConfirm] = useState<'remove' | 'transfer' | null>(null);
  const { submit: remove, isLoading: isRemoving } = useRemoveMember(member.id);
  const { submit: transfer, isLoading: isTransferring } = useTransferOwnership(
    member.id,
  );

  const isOwner = member.role === 'agency_owner';
  const pending = isPending(member);

  const act = async (run: () => Promise<unknown>, success: string) => {
    try {
      await run();
      setConfirm(null);
      onChanged();
      toast.success(success);
    } catch (error) {
      setConfirm(null);
      toast.error(errorMessage(error, t('actionError')));
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-3 p-4 lg:px-5">
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-2xl',
          isOwner ? 'bg-amber-50 text-amber-500' : 'bg-slate-100 text-slate-400',
        )}
      >
        {isOwner ? (
          <IconCrown className="size-5" />
        ) : (
          <IconUser className="size-5" />
        )}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {/* An invitee who has never signed in has no name yet — the phone
              number or email address they were invited by is who they are
              until then. Both are Latin text in an RTL page, so each needs its
              own direction: without it a leading `+`, or the `@`, renders at
              the wrong end. */}
          <span className="truncate font-medium text-slate-900">
            {member.name || <bdi dir="ltr">{memberIdentity(member)}</bdi>}
          </span>
          {member.isSelf && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
              {t('you')}
            </span>
          )}
          {pending && (
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-100">
              {t('pending')}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          {t(isOwner ? 'roleOwner' : 'roleMember')}
          {' · '}
          {format.dateTime(new Date(member.joinedAt), {
            dateStyle: 'medium',
          })}
        </p>
      </div>

      {canManage && !isOwner && (
        <div className="flex items-center gap-1.5">
          {/* Transfer is offered only for someone who has actually arrived:
              handing the agency to an unclaimed invitation would leave it
              owned by nobody who can log in. */}
          {!pending && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={isTransferring}
              onClick={() => setConfirm('transfer')}
            >
              <IconCrown className="size-4" />
              {t('makeOwner')}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-red-600"
            disabled={isRemoving}
            onClick={() => setConfirm('remove')}
          >
            {member.isSelf ? (
              <IconLogout className="size-4" />
            ) : (
              <IconTrash className="size-4" />
            )}
            {t(pending ? 'cancelInvite' : 'remove')}
          </Button>
        </div>
      )}

      <ConfirmModal
        isOpen={confirm === 'remove'}
        onClose={() => setConfirm(null)}
        onConfirm={() =>
          act(() => remove(), t(pending ? 'inviteCancelled' : 'removed'))
        }
        title={t(pending ? 'cancelInvite' : 'remove')}
        message={t(pending ? 'confirmCancel' : 'confirmRemove', {
          name: member.name || memberIdentity(member) || '',
        })}
        confirmButtonText={t(pending ? 'cancelInvite' : 'remove')}
      />

      <ConfirmModal
        isOpen={confirm === 'transfer'}
        onClose={() => setConfirm(null)}
        onConfirm={() => act(() => transfer(), t('ownerTransferred'))}
        title={t('makeOwner')}
        message={t('confirmTransfer', {
          name: member.name || memberIdentity(member) || '',
        })}
        confirmButtonText={t('makeOwner')}
      />
    </li>
  );
}
