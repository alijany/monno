'use client';

import { useManagerInput } from '@/components/manager/manager.component.picker';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button, Modal, ToggleSwitch } from '@/ui/atoms';
import { IconUserShare, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useChangeAgencyOwner } from './agencies.api';
import { AgencyAdminDetail } from './agencies.types';

/**
 * Name who owns the agency: hand over an agency staff onboarded under their own
 * account, replace a manager, or give an ownerless agency its first one.
 *
 * This moves the *membership*. Editing the manager changes the person's
 * account instead, which is why the two are separate buttons.
 */
export function ChangeManagerButton({
  detail,
  onSaved,
}: {
  detail: AgencyAdminDetail;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.agencies.detail.changeManager');
  const [isOpen, setIsOpen] = useState(false);
  const hasOwner = !!detail.ownerAccount;

  return (
    <>
      <Button
        type="button"
        variant={hasOwner && !detail.ownerIsStaff ? 'outline' : 'primary'}
        size="sm"
        onClick={() => setIsOpen(true)}
        className="gap-1.5"
      >
        <IconUserShare className="size-4" aria-hidden />
        {hasOwner ? t('open') : t('openAssign')}
      </Button>
      {/* Mounted only while open, so a closed form never keeps a picked person. */}
      {isOpen && (
        <ChangeManagerModal
          detail={detail}
          onClose={() => setIsOpen(false)}
          onSaved={onSaved}
        />
      )}
    </>
  );
}

function ChangeManagerModal({
  detail,
  onClose,
  onSaved,
}: {
  detail: AgencyAdminDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.agencies.detail.changeManager');
  const errorMessage = useApiErrorMessage();
  const { submit, isLoading } = useChangeAgencyOwner(detail.agency.id);
  const manager = useManagerInput({ disabled: isLoading });
  const [keepPrevious, setKeepPrevious] = useState(false);
  const [formError, setFormError] = useState<string>();

  const current = detail.ownerAccount;
  const currentLabel =
    [current?.firstName, current?.lastName].filter(Boolean).join(' ') ||
    current?.email ||
    current?.phone;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(undefined);
    const owner = manager.validate();
    if (!owner) return;

    try {
      await submit({
        ...owner,
        keepPreviousOwner: current ? keepPrevious : undefined,
      });
      toast.success(t('saved'));
      onSaved();
      onClose();
    } catch (error) {
      setFormError(errorMessage(error, t('error')));
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="!overflow-y-auto lg:min-w-[560px]">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5 lg:p-6" noValidate>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 lg:text-xl">
              {current ? t('title') : t('titleAssign')}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
              {t('intro')}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            className="!px-2"
            onClick={onClose}
            aria-label={t('close')}
          >
            <IconX className="size-5" />
          </Button>
        </div>

        {manager.fields}

        {current && (
          <div className="space-y-1.5 rounded-2xl border border-line p-4">
            <ToggleSwitch
              size="sm"
              label={t('keepPrevious', { name: currentLabel ?? '' })}
              labelClass="text-[13px] font-medium text-slate-700"
              checked={keepPrevious}
              onChange={setKeepPrevious}
              disabled={isLoading}
            />
            <p className="text-[12px] leading-5 text-slate-500">
              {keepPrevious ? t('keepPreviousOn') : t('keepPreviousOff')}
            </p>
          </div>
        )}

        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-5 text-amber-800">
          {t('notice')}
        </p>

        {formError && (
          <p role="alert" className="text-sm text-red-600">
            {formError}
          </p>
        )}

        <div className="flex gap-3">
          <Button type="submit" className="flex-1" disabled={isLoading}>
            {isLoading ? t('saving') : t('save')}
          </Button>
          <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
