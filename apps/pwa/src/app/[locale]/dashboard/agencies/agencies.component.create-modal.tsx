'use client';

import { useManagerInput } from '@/components/manager/manager.component.picker';
import { useRouter } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import {
  Button,
  Input,
  isInternationalPhone,
  Modal,
  PhoneInput,
  ToggleSwitch,
} from '@/ui/atoms';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { looksLikeUrl } from '../agency/website/website.types';
import { useCreateAgency } from './agencies.api';

type FieldErrors = Partial<Record<'name' | 'phone' | 'website', string>>;

const EMPTY_AGENCY = {
  name: '',
  phone: '',
  licenseNumber: '',
  website: '',
  crawlConsent: false,
  notes: '',
};

/**
 * Staff-side agency creation: the manager who will own it, then the agency's
 * identity. The new agency starts pending, so the form ends on its detail page,
 * where activation is recorded as its own decision with a reason (E4-9).
 */
export function CreateAgencyButton() {
  const t = useTranslations('dashboard.agencies.create');
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button size="sm" onClick={() => setIsOpen(true)} className="min-h-11 gap-1.5">
        <IconPlus className="size-4" />
        {t('open')}
      </Button>
      {/* Mounted only while open, so a closed form never keeps typed values. */}
      {isOpen && <CreateAgencyModal onClose={() => setIsOpen(false)} />}
    </>
  );
}

function CreateAgencyModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations('dashboard.agencies.create');
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  const { submit, isLoading } = useCreateAgency();
  const manager = useManagerInput({ disabled: isLoading });

  const [agency, setAgency] = useState(EMPTY_AGENCY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string>();

  const clearError = (field: keyof FieldErrors) =>
    setErrors((current) => ({ ...current, [field]: undefined }));

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const name = agency.name.trim();
    if (name.length < 2) next.name = t('validation.nameRequired');
    else if (name.length > 120) next.name = t('validation.nameTooLong');

    if (agency.phone && !isInternationalPhone(agency.phone)) {
      next.phone = t('validation.phone');
    }
    if (agency.website.trim() && !looksLikeUrl(agency.website)) {
      next.website = t('validation.website');
    }
    return next;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    // Both halves are checked before returning, so every problem shows at once.
    const owner = manager.validate();
    const found = validate();
    setErrors(found);
    setFormError(undefined);
    if (!owner || Object.values(found).some(Boolean)) return;

    const website = agency.website.trim();
    try {
      const created = await submit({
        name: agency.name.trim(),
        phone: agency.phone || undefined,
        licenseNumber: agency.licenseNumber.trim() || undefined,
        website: website || undefined,
        crawlConsent: website ? agency.crawlConsent : undefined,
        notes: agency.notes.trim() || undefined,
        owner,
      });
      toast.success(t('created', { name: created.name }));
      onClose();
      router.push(`/dashboard/agencies/${created.id}`);
    } catch (error) {
      setFormError(errorMessage(error, t('error')));
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="!overflow-y-auto lg:min-w-[560px]">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5 p-5 lg:p-6" noValidate>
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

        {manager.fields}

        <fieldset className="space-y-3 rounded-2xl border border-line p-4">
          <legend className="px-1 text-sm font-semibold text-slate-800">
            {t('agency.title')}
          </legend>

          <Input
            id="agency-name"
            packageId="agency-name"
            label={t('agency.name')}
            placeholder={t('agency.namePlaceholder')}
            value={agency.name}
            onChange={(event) => {
              setAgency((current) => ({ ...current, name: event.target.value }));
              clearError('name');
            }}
            error={errors.name}
            disabled={isLoading}
            aria-required
          />
          <PhoneInput
            id="agency-phone"
            label={t('agency.phone')}
            value={agency.phone}
            onChange={(value) => {
              setAgency((current) => ({ ...current, phone: value }));
              clearError('phone');
            }}
            error={errors.phone}
            disabled={isLoading}
          />
          <Input
            id="agency-license"
            packageId="agency-license"
            label={t('agency.license')}
            value={agency.licenseNumber}
            onChange={(event) =>
              setAgency((current) => ({ ...current, licenseNumber: event.target.value }))
            }
            maxLength={60}
            disabled={isLoading}
          />
          <Input
            id="agency-website"
            packageId="agency-website"
            dir="ltr"
            label={t('agency.website')}
            placeholder="example.com"
            value={agency.website}
            onChange={(event) => {
              setAgency((current) => ({ ...current, website: event.target.value }));
              clearError('website');
            }}
            error={errors.website}
            maxLength={255}
            disabled={isLoading}
          />
          {agency.website.trim() && (
            <div className="space-y-1 rounded-xl bg-slate-50 px-3 py-2.5">
              <ToggleSwitch
                size="sm"
                label={t('agency.crawlConsent')}
                labelClass="text-[13px] font-medium text-slate-700"
                checked={agency.crawlConsent}
                onChange={(checked) =>
                  setAgency((current) => ({ ...current, crawlConsent: checked }))
                }
                disabled={isLoading}
              />
              <p className="text-[12px] leading-5 text-slate-500">
                {t('agency.crawlConsentHint')}
              </p>
            </div>
          )}
          <Input
            id="agency-notes"
            packageId="agency-notes"
            textarea
            rows={2}
            label={t('agency.notes')}
            placeholder={t('agency.notesPlaceholder')}
            value={agency.notes}
            onChange={(event) =>
              setAgency((current) => ({ ...current, notes: event.target.value }))
            }
            maxLength={2000}
            disabled={isLoading}
          />
        </fieldset>

        <p className="text-[12px] leading-5 text-slate-500">{t('pendingHint')}</p>

        {formError && (
          <p role="alert" className="text-sm text-red-600">
            {formError}
          </p>
        )}

        <div className="flex gap-3">
          <Button type="submit" className="flex-1" disabled={isLoading}>
            {isLoading ? t('submitting') : t('submit')}
          </Button>
          <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
