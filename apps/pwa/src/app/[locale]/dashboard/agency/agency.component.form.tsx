'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { Button, Input, isInternationalPhone, PhoneInput } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  IconBrandInstagram,
  IconCheck,
  IconInfoCircle,
  IconWorldWww,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo } from 'react';
import { Controller, useForm, UseFormRegister } from 'react-hook-form';
import { toast } from 'react-toastify';
import { z } from 'zod';
import {
  looksLikeUrl,
  websiteState,
  websiteStateTone,
} from './website/website.types';
import { useCreateMyAgency, useUpdateMyAgency } from './agency.api';
import { agencyStatusTone, MyAgency } from './agency.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

export interface AgencyFormData {
  name: string;
  phone: string;
  licenseNumber: string;
  website: string;
}

/**
 * The identity fields' rules, shared with registration
 * (`/for-agencies/register`) so the two cannot accept different agencies.
 */
export function useAgencyFormSchema() {
  const t = useTranslations('dashboard.agencyForm');
  return useMemo(
    () =>
      z.object({
        name: z
          .string()
          .min(2, t('validation.nameRequired'))
          .max(120, t('validation.nameTooLong')),
        phone: z
          .string()
          .refine((value) => !value || isInternationalPhone(value), t('validation.phone')),
        licenseNumber: z
          .string()
          .max(60, t('validation.licenseTooLong'))
          .or(z.literal('')),
        website: z
          .string()
          .max(255, t('validation.websiteTooLong'))
          .refine(
            (value) => !value.trim() || looksLikeUrl(value),
            t('validation.website'),
          ),
      }),
    [t],
  );
}

/**
 * Agency identity (E4-1). Create and edit are one form: the fields are
 * identical, and an agency filling it the first time is doing the same job as
 * one correcting a phone number a month later.
 */
export function AgencyForm({
  agency,
  onSaved,
}: {
  agency: MyAgency | null;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.agencyForm');
  const tStatus = useTranslations('dashboard.agencyStatus');
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  const { submit: create, isLoading: isCreating } = useCreateMyAgency();
  const { submit: update, isLoading: isUpdating } = useUpdateMyAgency();
  const isSaving = isCreating || isUpdating;
  const agencySchema = useAgencyFormSchema();

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<AgencyFormData>({
    resolver: zodResolver(agencySchema),
    defaultValues: toFormValues(agency),
  });

  useEffect(() => {
    reset(toFormValues(agency));
  }, [agency, reset]);

  const onSubmit = async (data: AgencyFormData) => {
    const payload = {
      name: data.name.trim(),
      phone: data.phone || undefined,
      licenseNumber: data.licenseNumber || undefined,
    };

    try {
      if (agency) {
        // Identity only. The website has its own endpoint so that editing a
        // phone number can never carry a change of crawl consent with it.
        await update(payload);
        toast.success(t('updated'));
      } else {
        // Address only — the channel is created un-consented and the grant is
        // its own act on the website surface (E4-11).
        await create({ ...payload, website: data.website.trim() || undefined });
        toast.success(t('created'));
      }
      reset(data);
      onSaved();
      if (!agency) router.replace(setupReturnPath() ?? '/dashboard');
    } catch (error) {
      toast.error(errorMessage(error, t('saveError')));
    }
  };

  const statusTone = agency ? agencyStatusTone[agency.status] : null;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm lg:p-6"
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
            {t('title')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {agency
              ? t('editIntro')
              : t('createIntro')}
          </p>
        </div>
        <Button type="submit" size="sm" disabled={!isDirty || isSaving} className="gap-1.5">
          <IconCheck className="size-4" />
          {isSaving
            ? t('saving')
            : agency
              ? t('saveAction')
              : t('createAction')}
        </Button>
      </div>

      {statusTone && (
        <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-slate-50 px-4 py-3">
          <span className="text-sm text-slate-500">{t('status')}</span>
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
              statusTone,
            )}
          >
            {tStatus(`${agency!.status}.label`)}
          </span>
          <span className="text-xs leading-5 text-slate-500">
            {tStatus(`${agency!.status}.hint`)}
          </span>
        </div>
      )}

      <div className="space-y-5">
        <Input
          label={t('nameLabel')}
          placeholder={t('namePlaceholder')}
          {...register('name')}
          error={errors.name?.message}
          disabled={isSaving}
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Controller
            name="phone"
            control={control}
            render={({ field }) => (
              <PhoneInput
                label={t('phoneLabel')}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors.phone?.message}
                disabled={isSaving}
              />
            )}
          />
          <Input
            label={t('licenseLabel')}
            placeholder={t('licensePlaceholder')}
            {...register('licenseNumber')}
            error={errors.licenseNumber?.message}
            disabled={isSaving}
          />
        </div>

        <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
          <IconInfoCircle className="mt-0.5 size-4 shrink-0" />
          {t('phoneHint')}
        </p>

        {/*
          Asked at signup because that is the cheapest moment to capture it
          (E4-8) — but only here, and only the address. Once the agency exists
          the website moves to its own surface, so that saving a corrected phone
          number can never re-affirm or withdraw crawl consent as a side effect.
        */}
        {agency ? (
          <WebsiteSummary agency={agency} />
        ) : (
          <WebsiteFields
            register={register}
            error={errors.website?.message}
            disabled={isSaving}
          />
        )}

        {agency?.instagramHandle && (
          <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            <IconBrandInstagram className="size-4 shrink-0 text-slate-400" />
            <span>{t('instagramLabel')}</span>
            <span dir="ltr" className="font-medium text-slate-800">
              @{agency.instagramHandle}
            </span>
          </div>
        )}
      </div>
    </form>
  );
}

/**
 * Signup's website block — the address, and nothing else (E4-11).
 *
 * There used to be a consent switch here. It is gone, not because the answer
 * changed but because it was never a question worth asking at this moment:
 * reading the site is the entire point of the field, and a switch defaulting to
 * "yes" next to an explanation the agency has not read yet is a decision
 * dressed as a choice. Supplying an address grants reading it, the terms carry
 * the disclosure, and the note below states it in place with the link — so the
 * agency is told here, and can turn it off on the website surface whenever.
 */
export function WebsiteFields({
  register,
  error,
  disabled,
}: {
  register: UseFormRegister<AgencyFormData>;
  error?: string;
  disabled: boolean;
}) {
  const t = useTranslations('dashboard.agencyForm.website');

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 p-4">
      <div>
        <p className="flex items-center gap-2 font-medium text-slate-800">
          <IconWorldWww className="size-4 text-slate-400" />
          {t('title')}
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          {t('body')}
        </p>
      </div>

      <Input
        placeholder={t('placeholder')}
        dir="ltr"
        className="text-start"
        {...register('website')}
        error={error}
        disabled={disabled}
      />

      <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
        <IconInfoCircle className="mt-0.5 size-4 shrink-0" />
        <span>
          {t('consentPrefix')}
          <Link
            href="/terms"
            className="font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-900"
          >
            {t('consentLink')}
          </Link>
          {t('consentSuffix')}
        </span>
      </p>
    </div>
  );
}

/** After signup the website is read-only here, with its own surface one tap away. */
function WebsiteSummary({ agency }: { agency: MyAgency }) {
  const t = useTranslations('dashboard.agencyForm.website');
  const tState = useTranslations('dashboard.websiteStates');
  const state = agency.website ? websiteState(agency.website) : null;

  return (
    <Link
      href="/dashboard/agency/website"
      className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600 transition hover:bg-slate-100"
    >
      <span className="flex min-w-0 items-center gap-2">
        <IconWorldWww className="size-4 shrink-0 text-slate-400" />
        <span className="shrink-0">{t('summaryLabel')}</span>
        {agency.website ? (
          <>
            <span
              dir="ltr"
              className="truncate font-medium text-slate-800"
            >
              {agency.website.url.replace(/^https?:\/\//, '')}
            </span>
            {state && (
              <span
                className={cn(
                  'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1',
                  websiteStateTone[state],
                )}
              >
                {tState(`${state}.label`)}
              </span>
            )}
          </>
        ) : (
          <span className="text-slate-500">{t('notAdded')}</span>
        )}
      </span>
      <span className="shrink-0 text-xs font-medium text-primary-700">
        {t('manage')}
      </span>
    </Link>
  );
}

function toFormValues(agency: MyAgency | null): AgencyFormData {
  return {
    name: agency?.name ?? '',
    phone: agency?.phone ?? '',
    licenseNumber: agency?.licenseNumber ?? '',
    website: '',
  };
}

/**
 * Where a just-created agency goes when setup was entered from another panel
 * page (`?return=/dashboard/...`, e.g. the future-features request page).
 * Read at submit time rather than through `useSearchParams`, which would need a
 * Suspense boundary on this statically rendered route. Only same-app dashboard
 * paths are honoured, so the parameter cannot send anyone off-site.
 */
function setupReturnPath(): string | null {
  const value = new URLSearchParams(window.location.search).get('return');
  return value?.startsWith('/dashboard/') && !value.includes('//')
    ? value
    : null;
}
