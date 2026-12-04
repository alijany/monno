'use client';

import { useCreateMyAgency } from '@/app/[locale]/dashboard/agency/agency.api';
import {
  AgencyFormData,
  useAgencyFormSchema,
  WebsiteFields,
} from '@/app/[locale]/dashboard/agency/agency.component.form';
import { JoinDetailsProps, JoinFlow } from '@/components/auth/auth.component.join-flow';
import { safeRedirectPath } from '@/components/auth/auth.component.modal';
import { useAuth } from '@/components/auth/auth.context.provider';
import { Button, Input, PhoneInput } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import { IconInfoCircle } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'react-toastify';

const emptyAgency: AgencyFormData = {
  name: '',
  phone: '',
  licenseNumber: '',
  website: '',
};

/**
 * Register first, sign in last. One agency per account (the API refuses a
 * second), so an account that already has one goes straight to its panel —
 * or back to the panel page that sent it here (`?redirect=`).
 */
export function AgencyRegisterFlow() {
  const t = useTranslations('dashboard.agencyForm');
  const searchParams = useSearchParams();
  const { isAuthenticated, agencyMemberships, refreshProfile } = useAuth();
  const { submit: create } = useCreateMyAgency();

  const redirect = safeRedirectPath(searchParams.get('redirect'));
  const doneHref = redirect?.startsWith('/dashboard') ? redirect : '/dashboard';

  const submit = async (values: AgencyFormData) => {
    await create({
      name: values.name.trim(),
      phone: values.phone || undefined,
      licenseNumber: values.licenseNumber || undefined,
      // Address only — consent to read it is its own act in the panel (E4-11).
      website: values.website.trim() || undefined,
    });
    toast.success(t('created'));
    // The membership arrives with the profile, and with it the agency the
    // panel acts for; that is what marks the flow done.
    refreshProfile();
  };

  return (
    <JoinFlow<AgencyFormData>
      draftKey="join:agency-registration"
      loginIntent="agencyRegister"
      done={isAuthenticated && agencyMemberships.length > 0}
      doneHref={doneHref}
      submit={submit}
      Details={AgencyRegisterForm}
    />
  );
}

function AgencyRegisterForm({
  initialValues,
  signedIn,
  onContinue,
}: JoinDetailsProps<AgencyFormData>) {
  const t = useTranslations('dashboard.agencyForm');
  const tRegister = useTranslations('agencyLanding.register');
  const schema = useAgencyFormSchema();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<AgencyFormData>({
    resolver: zodResolver(schema),
    defaultValues: initialValues ?? emptyAgency,
  });

  return (
    <form
      onSubmit={handleSubmit(onContinue)}
      noValidate
      className="space-y-5 rounded-2xl border border-line bg-white p-4 lg:p-6"
    >
      <Input
        label={t('nameLabel')}
        placeholder={t('namePlaceholder')}
        error={errors.name?.message}
        {...register('name')}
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
            />
          )}
        />
        <Input
          label={t('licenseLabel')}
          placeholder={t('licensePlaceholder')}
          error={errors.licenseNumber?.message}
          {...register('licenseNumber')}
        />
      </div>

      <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
        <IconInfoCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t('phoneHint')}
      </p>

      <WebsiteFields
        register={register}
        error={errors.website?.message}
        disabled={false}
      />

      <Button type="submit" className="w-full sm:w-auto">
        {signedIn ? tRegister('submit') : tRegister('continue')}
      </Button>
    </form>
  );
}
