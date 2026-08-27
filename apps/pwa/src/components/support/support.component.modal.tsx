'use client';

import { useMyAgencyMemberships } from '@/app/[locale]/dashboard/agency/agency.api';
import { brand } from '@/config/brand.config';
import { Button, Input, Modal } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  IconBuildingStore,
  IconCheck,
  IconPhone,
  IconShieldCheck,
  IconUser,
  IconX,
} from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../auth/auth.context.provider';
import { useCreateSupportInquiry } from './support.api';
import type { SupportInquiryLocale } from './support.types';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SupportFormData {
  message: string;
  phone: string;
}

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

/**
 * The profile stores E.164 (`+989121234567`); the inquiry contract is the local
 * form (`09121234567`). Anything that does not parse leaves the field empty
 * rather than prefilling a number we would then fail to validate.
 */
function toLocalPhone(phone?: string) {
  const digits = normalizeDigits(phone?.trim() ?? '');
  const local = digits.replace(/^(\+98|0098|98)/, '0');
  return /^09\d{9}$/.test(local) ? local : '';
}

/**
 * What the server will record as `contactName`, derived the same way here so the
 * member is shown the identity the operator will actually see. `name` is a
 * getter on the user entity and is never serialised, so the panel has to
 * compose it from the two stored fields; with neither set, the phone is the
 * truthful answer and the one the row carries.
 */
function displayName(user: {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
}) {
  // An account created by email sign-in has no phone, so the identifier it was
  // created with is the last resort rather than the phone alone.
  return (
    `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() ||
    user.phone ||
    user.email ||
    ''
  );
}

/**
 * Support, as a request that leaves a record (E7-6). The form asks only for what
 * we do not already know — the problem and the callback number — because the
 * panel already holds the member's identity and their agency; asking them to
 * retype it is how a form tells its user it does not know them.
 *
 * Deliberately not the landing page's `AgencyInquiryForm`: that one collects
 * identity from a stranger, this one displays identity we have already proven.
 * They share the pipeline, not the component.
 */
export function SupportModal({ isOpen, onClose }: SupportModalProps) {
  const tShell = useTranslations('dashboard.shell');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="flex flex-col gap-5 bg-white px-4 py-6 lg:min-w-[480px] lg:rounded-2xl lg:px-6"
    >
      <div className="flex items-center justify-between">
        <div className="text-lg font-bold text-slate-700 lg:text-xl">
          {tShell('support')}
        </div>
        <Button
          variant="outline"
          className="!px-2"
          onClick={onClose}
          aria-label={tShell('close')}
        >
          <IconX className="size-5" />
        </Button>
      </div>

      {/* Its own component so the transition's unmount is what resets it: every
          opening is a fresh form, and a message already answered never comes
          back looking like an unsent draft. */}
      <SupportForm onClose={onClose} />
    </Modal>
  );
}

function SupportForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('dashboard.support');
  const tShell = useTranslations('dashboard.shell');
  const locale = useLocale() as SupportInquiryLocale;
  const { user, selectedAgencyId, agencyMemberships } = useAuth();
  const { submit, isLoading } = useCreateSupportInquiry();
  const [requestError, setRequestError] = useState<string | null>(null);
  const [submittedPhone, setSubmittedPhone] = useState<string | null>(null);

  // Names only, and skipped entirely for an account with no membership — the
  // same call the context switcher makes, so it is already in the SWR cache.
  const { data } = useMyAgencyMemberships(agencyMemberships.length > 0);
  const agencyName = data?.items.find(
    (item) => item.agencyId === selectedAgencyId,
  )?.name;
  const contactName = user ? displayName(user) : undefined;

  const schema = useMemo(
    () =>
      z.object({
        message: z
          .string()
          .trim()
          .min(3, t('validation.messageRequired'))
          .max(1000, t('validation.messageTooLong')),
        phone: z
          .string()
          .refine(
            (value) => /^09\d{9}$/.test(normalizeDigits(value.trim())),
            t('validation.phone'),
          ),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SupportFormData>({
    resolver: zodResolver(schema),
    defaultValues: { message: '', phone: toLocalPhone(user?.phone) },
  });

  const onSubmit = async (formData: SupportFormData) => {
    setRequestError(null);
    const phone = normalizeDigits(formData.phone.trim());

    try {
      await submit({ message: formData.message.trim(), phone, locale });
      setSubmittedPhone(phone);
    } catch {
      setRequestError(t('requestError'));
    }
  };

  if (submittedPhone) {
    return (
      <div className="flex flex-col items-start" aria-live="polite">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary-50 text-primary-700 ring-1 ring-primary-200">
          <IconCheck className="size-5" stroke={2} aria-hidden />
        </span>
        <h2 className="mt-4 font-bold text-slate-800">{t('success.title')}</h2>
        <p className="mt-2 text-sm leading-7 text-slate-600">
          {t.rich('success.body', {
            phone: () => (
              <bdi className="font-semibold text-slate-800" dir="ltr">
                {submittedPhone}
              </bdi>
            ),
          })}
        </p>
        <div className="mt-5 flex w-full justify-end">
          <Button variant="secondary" onClick={onClose}>
            {tShell('close')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <fieldset disabled={isLoading} className="flex flex-col gap-4">
        <p className="text-sm leading-6 text-slate-600">{t('intro')}</p>

        <div className="flex flex-col gap-2 rounded-xl bg-canvas p-3 text-sm">
          {agencyName && (
            <div className="flex items-center gap-2 text-slate-700">
              <IconBuildingStore
                className="size-4 shrink-0 text-slate-400"
                stroke={1.8}
                aria-hidden
              />
              <span className="text-slate-500">{t('agencyLabel')}</span>
              <span className="truncate font-medium">{agencyName}</span>
            </div>
          )}
          {contactName && (
            <div className="flex items-center gap-2 text-slate-700">
              <IconUser
                className="size-4 shrink-0 text-slate-400"
                stroke={1.8}
                aria-hidden
              />
              <span className="text-slate-500">{t('contactLabel')}</span>
              <bdi className="truncate font-medium">{contactName}</bdi>
            </div>
          )}
        </div>

        <Input
          textarea
          rows={4}
          autoFocus
          label={t('messageLabel')}
          placeholder={t('messagePlaceholder')}
          error={errors.message?.message}
          {...register('message')}
        />

        <div>
          <Input
            label={t('phoneLabel')}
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

        {requestError && (
          <p
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm leading-6 text-red-700"
            role="alert"
          >
            {requestError}
          </p>
        )}

        <div className="flex items-start gap-2 border-t border-line pt-4 text-xs leading-5 text-slate-500">
          <IconShieldCheck
            className="mt-0.5 size-4 shrink-0 text-primary-700"
            stroke={1.8}
            aria-hidden
          />
          <p>{t('contactNotice')}</p>
        </div>

        {/* Above the action row on purpose: reachable in tab order before the
            submit button, and never mistaken for the primary way to ask. */}
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <IconPhone className="size-4 shrink-0" stroke={1.8} aria-hidden />
          <span>{t('urgentLine')}</span>
          <a
            href={`tel:${brand.contact.supportPhone}`}
            className="rounded font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            dir="ltr"
          >
            {brand.contact.supportPhoneDisplay}
          </a>
        </p>

        <div className="flex justify-end">
          <Button type="submit" disabled={isLoading}>
            {isLoading ? t('submitting') : t('submit')}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
