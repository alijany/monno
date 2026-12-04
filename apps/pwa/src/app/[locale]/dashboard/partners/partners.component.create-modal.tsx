'use client';

import { useManagerInput } from '@/components/manager/manager.component.picker';
import { useRouter } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button, Modal } from '@/ui/atoms';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { PartnerApplicationForm } from '../partner/partner.component.form';
import { PartnerApplicationPayload } from '../partner/partner.types';
import { useCreatePartner } from './partners.api';

/**
 * Staff-side partner creation: the manager who will own the partner account,
 * then the same application an applicant fills in. Starts pending, so the form
 * ends on the detail page, where the approval is recorded.
 */
export function CreatePartnerButton() {
  const t = useTranslations('partner.admin.create');
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button size="sm" onClick={() => setIsOpen(true)} className="min-h-11 gap-1.5">
        <IconPlus className="size-4" aria-hidden />
        {t('open')}
      </Button>
      {/* Mounted only while open, so a closed form never keeps typed values. */}
      {isOpen && <CreatePartnerModal onClose={() => setIsOpen(false)} />}
    </>
  );
}

function CreatePartnerModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations('partner.admin.create');
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  const { submit, isLoading } = useCreatePartner();
  const manager = useManagerInput({ disabled: isLoading });
  const [formError, setFormError] = useState<string>();

  // The application form validates its own fields and hands the payload over;
  // the manager is checked here, then both go to the API as one request.
  const create = async (application: PartnerApplicationPayload) => {
    setFormError(undefined);
    const owner = manager.validate();
    if (!owner) return;

    try {
      const { partner } = await submit({ ...application, owner });
      toast.success(t('created', { name: partner.displayName }));
      onClose();
      router.push(`/dashboard/partners/${partner.id}`);
    } catch (error) {
      setFormError(errorMessage(error, t('error')));
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="!overflow-y-auto lg:min-w-[600px]">
      <div className="flex flex-col gap-5 p-5 lg:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 lg:text-xl">{t('title')}</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{t('intro')}</p>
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

        {/* Disabled as a whole while saving: the application form's own submit
            button cannot see this request's pending state. */}
        <fieldset disabled={isLoading} className="flex flex-col gap-5">
          {manager.fields}

          {formError && (
            <p
              role="alert"
              className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm leading-6 text-red-700"
            >
              {formError}
            </p>
          )}

          <PartnerApplicationForm
            onContinue={create}
            submitLabel={isLoading ? t('submitting') : t('submit')}
            onCancel={onClose}
          />
        </fieldset>
      </div>
    </Modal>
  );
}
