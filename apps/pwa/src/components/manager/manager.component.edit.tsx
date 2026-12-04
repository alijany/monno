'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import {
  Button,
  Input,
  isInternationalPhone,
  Modal,
  PhoneInput,
} from '@/ui/atoms';
import { IconPencil, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useUpdateManager } from './manager.api';
import { looksLikeEmail, NameFields } from './manager.component.picker';
import { ManagerAccount } from './manager.types';

/**
 * Staff correcting a manager's name, phone or email. Edits the person's
 * *account* — their sign-in identity everywhere — so the form says so before
 * anything is saved.
 *
 * `endpoint` is the owning domain's route (`/agencies/:id/owner`), which
 * resolves whose account from its own row.
 */
export function ManagerEditButton({
  account,
  endpoint,
  onSaved,
}: {
  account: ManagerAccount;
  endpoint: string;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.manager.edit');
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(true)}
        className="gap-1.5"
      >
        <IconPencil className="size-4" aria-hidden />
        {t('open')}
      </Button>
      {/* Mounted only while open, so reopening starts from the saved values. */}
      {isOpen && (
        <ManagerEditModal
          account={account}
          endpoint={endpoint}
          onClose={() => setIsOpen(false)}
          onSaved={onSaved}
        />
      )}
    </>
  );
}

function ManagerEditModal({
  account,
  endpoint,
  onClose,
  onSaved,
}: {
  account: ManagerAccount;
  endpoint: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.manager');
  const errorMessage = useApiErrorMessage();
  const { submit, isLoading } = useUpdateManager(endpoint);
  const [form, setForm] = useState({
    firstName: account.firstName ?? '',
    lastName: account.lastName ?? '',
    phone: account.phone ?? '',
    email: account.email ?? '',
  });
  const [errors, setErrors] = useState<{ phone?: string; email?: string }>({});
  const [formError, setFormError] = useState<string>();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const email = form.email.trim();
    const next: typeof errors = {};
    if (form.phone && !isInternationalPhone(form.phone)) {
      next.phone = t('validation.phone');
    }
    if (email && !looksLikeEmail(email)) next.email = t('validation.email');
    setErrors(next);
    setFormError(undefined);
    if (next.phone || next.email) return;
    if (!form.phone && !email) {
      setFormError(t('edit.identityRequired'));
      return;
    }

    try {
      // Every field is sent: an emptied one is a deliberate clear.
      await submit({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone,
        email: email.toLowerCase(),
      });
      toast.success(t('edit.saved'));
      onSaved();
      onClose();
    } catch (error) {
      setFormError(errorMessage(error, t('edit.error')));
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="!overflow-y-auto lg:min-w-[520px]">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5 lg:p-6" noValidate>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 lg:text-xl">
              {t('edit.title')}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
              {t('edit.intro')}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            className="!px-2"
            onClick={onClose}
            aria-label={t('edit.close')}
          >
            <IconX className="size-5" />
          </Button>
        </div>

        <NameFields
          firstName={form.firstName}
          lastName={form.lastName}
          onChange={(names) => setForm((current) => ({ ...current, ...names }))}
          disabled={isLoading}
        />
        <PhoneInput
          id="manager-edit-phone"
          label={t('edit.phone')}
          value={form.phone}
          onChange={(value) => {
            setForm((current) => ({ ...current, phone: value }));
            setErrors((current) => ({ ...current, phone: undefined }));
          }}
          error={errors.phone}
          disabled={isLoading}
        />
        <Input
          id="manager-edit-email"
          packageId="manager-edit-email"
          type="email"
          dir="ltr"
          label={t('edit.email')}
          value={form.email}
          onChange={(event) => {
            setForm((current) => ({ ...current, email: event.target.value }));
            setErrors((current) => ({ ...current, email: undefined }));
          }}
          error={errors.email}
          disabled={isLoading}
        />

        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-5 text-amber-800">
          {t('edit.signInHint')}
        </p>

        {formError && (
          <p role="alert" className="text-sm text-red-600">
            {formError}
          </p>
        )}

        <div className="flex gap-3">
          <Button type="submit" className="flex-1" disabled={isLoading}>
            {isLoading ? t('edit.saving') : t('edit.save')}
          </Button>
          <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
            {t('edit.cancel')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
