'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  IconBuildingStore,
  IconCheck,
  IconMessageCircleQuestion,
  IconPresentation,
  IconShieldCheck,
} from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm, UseFormRegisterReturn, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useCreateAgencyInquiry } from './agency-inquiry.api';
import type {
  AgencyInquiryKind,
  AgencyInquiryLocale,
} from './agency-inquiry.types';

interface InquiryFormData {
  kind: AgencyInquiryKind;
  agencyName: string;
  contactName: string;
  phone: string;
  message: string;
}

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

export function AgencyInquiryForm() {
  const t = useTranslations('agencyLanding.inquiry');
  const locale = useLocale() as AgencyInquiryLocale;
  const { submit, isLoading } = useCreateAgencyInquiry();
  const [requestError, setRequestError] = useState<string | null>(null);
  const [submittedPhone, setSubmittedPhone] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        kind: z.enum(['demo', 'contact'], {
          required_error: t('validation.kind'),
        }),
        agencyName: z
          .string()
          .trim()
          .min(2, t('validation.agencyNameRequired'))
          .max(120, t('validation.agencyNameTooLong')),
        contactName: z
          .string()
          .trim()
          .min(2, t('validation.contactNameRequired'))
          .max(100, t('validation.contactNameTooLong')),
        phone: z
          .string()
          .refine(
            (value) => /^09\d{9}$/.test(normalizeDigits(value.trim())),
            t('validation.phone'),
          ),
        message: z
          .string()
          .trim()
          .refine(
            (value) => !value || value.length >= 3,
            t('validation.messageTooShort'),
          )
          .refine(
            (value) => value.length <= 1000,
            t('validation.messageTooLong'),
          ),
      }),
    [t],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InquiryFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      kind: 'demo',
      agencyName: '',
      contactName: '',
      phone: '',
      message: '',
    },
  });
  const selectedKind = useWatch({ control, name: 'kind' });

  const onSubmit = async (data: InquiryFormData) => {
    setRequestError(null);
    const phone = normalizeDigits(data.phone.trim());

    try {
      await submit({
        kind: data.kind,
        agencyName: data.agencyName.trim(),
        contactName: data.contactName.trim(),
        phone,
        message: data.message.trim() || undefined,
        locale,
      });
      setSubmittedPhone(phone);
    } catch {
      setRequestError(t('requestError'));
    }
  };

  if (submittedPhone) {
    return (
      <div
        className="flex min-h-[30rem] flex-col items-start justify-center rounded-2xl border border-primary-200 bg-primary-50 p-6 sm:p-8"
        aria-live="polite"
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-white text-primary-700 ring-1 ring-primary-200">
          <IconCheck className="size-6" stroke={2} aria-hidden />
        </span>
        <h3 className="mt-5 text-xl font-black tracking-[-0.02em] text-brand-ink">
          {t('success.title')}
        </h3>
        <p className="mt-3 max-w-md text-sm leading-7 text-slate-600">
          {t.rich('success.body', {
            phone: () => (
              <bdi className="font-semibold text-slate-800" dir="ltr">
                {submittedPhone}
              </bdi>
            ),
          })}
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href="/login?intent=signup">
            <Button>{t('success.setupAction')}</Button>
          </Link>
          <Button
            variant="outline"
            onClick={() => {
              reset();
              setSubmittedPhone(null);
            }}
          >
            {t('success.anotherAction')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="rounded-2xl border border-line bg-white p-5 sm:p-7"
    >
      <fieldset disabled={isLoading}>
        <legend className="text-[13px] font-semibold text-slate-800">
          {t('kindLabel')}
        </legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <KindChoice
            value="demo"
            selected={selectedKind === 'demo'}
            label={t('kinds.demo.label')}
            body={t('kinds.demo.body')}
            icon={<IconPresentation className="size-5" stroke={1.8} />}
            register={register('kind')}
          />
          <KindChoice
            value="contact"
            selected={selectedKind === 'contact'}
            label={t('kinds.contact.label')}
            body={t('kinds.contact.body')}
            icon={<IconMessageCircleQuestion className="size-5" stroke={1.8} />}
            register={register('kind')}
          />
        </div>
        {errors.kind?.message && (
          <p className="mt-1 text-sm text-red-600" role="alert">
            {errors.kind.message}
          </p>
        )}

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Input
            label={t('agencyNameLabel')}
            placeholder={t('agencyNamePlaceholder')}
            autoComplete="organization"
            icon={<IconBuildingStore className="size-4" stroke={1.8} />}
            error={errors.agencyName?.message}
            {...register('agencyName')}
          />
          <Input
            label={t('contactNameLabel')}
            placeholder={t('contactNamePlaceholder')}
            autoComplete="name"
            error={errors.contactName?.message}
            {...register('contactName')}
          />
        </div>

        <div className="mt-5">
          <Input
            label={t('phoneLabel')}
            placeholder={t('phonePlaceholder')}
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            dir="ltr"
            className="text-start"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <p className="mt-1.5 text-xs leading-5 text-slate-500">
            {t('phoneHint')}
          </p>
        </div>

        <div className="mt-5">
          <Input
            textarea
            rows={4}
            label={t('messageLabel')}
            placeholder={t('messagePlaceholder')}
            error={errors.message?.message}
            {...register('message')}
          />
        </div>

        {requestError && (
          <p
            className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm leading-6 text-red-700"
            role="alert"
          >
            {requestError}
          </p>
        )}

        <div className="mt-5 flex items-start gap-2 border-t border-line pt-5 text-xs leading-5 text-slate-500">
          <IconShieldCheck
            className="mt-0.5 size-4 shrink-0 text-primary-700"
            stroke={1.8}
            aria-hidden
          />
          <p>{t('contactNotice')}</p>
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={isLoading}
          className="mt-5 w-full sm:w-auto"
        >
          {isLoading ? t('submitting') : t('submit')}
        </Button>
      </fieldset>
    </form>
  );
}

function KindChoice({
  value,
  selected,
  label,
  body,
  icon,
  register,
}: {
  value: AgencyInquiryKind;
  selected: boolean;
  label: string;
  body: string;
  icon: React.ReactNode;
  register: UseFormRegisterReturn<'kind'>;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2',
        selected
          ? 'border-primary-200 bg-primary-50'
          : 'border-line bg-white hover:bg-canvas',
      )}
    >
      <input type="radio" value={value} className="sr-only" {...register} />
      <span
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
          selected
            ? 'bg-white text-primary-700 ring-1 ring-primary-200'
            : 'bg-slate-50 text-slate-500',
        )}
        aria-hidden
      >
        {icon}
      </span>
      <span>
        <span className="block text-[13px] font-semibold text-slate-800">
          {label}
        </span>
        <span className="mt-0.5 block text-xs leading-5 text-slate-500">
          {body}
        </span>
      </span>
    </label>
  );
}
