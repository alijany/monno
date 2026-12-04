'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import type { ApiError } from '@/libs/api/api.types.error';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconLoader2,
  IconPlus,
  IconShieldCheck,
  IconTrash,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { toast } from 'react-toastify';
import { z } from 'zod';
import {
  useApplyPartner,
  useSlugAvailability,
  useUpdatePartner,
} from './partner.api';
import {
  MyPartner,
  normalizeSlug,
  PARTNER_CHANNEL_TYPES,
  PARTNER_CHANNELS_MAX,
  PARTNER_SLUG_MAX,
  PARTNER_SLUG_MIN,
  PARTNER_SLUG_PATTERN,
  PartnerApplicationPayload,
  PartnerChannelType,
  storefrontAddress,
} from './partner.types';

const selectClassName =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition-colors duration-200 ease-out focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary';

interface PartnerFormData {
  displayName: string;
  bio: string;
  slug: string;
  channels: { type: PartnerChannelType; url: string }[];
  audienceDescription: string;
}

/** The API's `IsUrl` rule: http(s), with a host that has a top-level domain. */
const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname.includes('.')
    );
  } catch {
    return false;
  }
};

const isWellFormedSlug = (slug: string) =>
  slug.length >= PARTNER_SLUG_MIN &&
  slug.length <= PARTNER_SLUG_MAX &&
  PARTNER_SLUG_PATTERN.test(slug);

/**
 * The application, both for a first submission and for editing one that is
 * still under review or was rejected. The submit label says which of the three
 * it is, because answering a rejection sends the application back to review.
 */
export function PartnerApplicationForm({
  partner,
  initialValues,
  onSaved,
  onContinue,
  checkSlug = true,
  submitLabel: submitLabelOverride,
  onCancel,
}: {
  /** Absent for a first application. */
  partner?: MyPartner;
  /** A first application's restored draft (`/for-partners/apply`). */
  initialValues?: PartnerApplicationPayload;
  onSaved?: (partner: MyPartner) => void;
  /**
   * The validated application is handed over instead of saved — the public
   * apply flow saves it itself, after signing the visitor in if needed.
   */
  onContinue?: (payload: PartnerApplicationPayload) => void;
  /**
   * Live slug availability. Off for a signed-out visitor: the check needs a
   * session, so the slug is then checked when the application is submitted.
   */
  checkSlug?: boolean;
  submitLabel?: string;
  onCancel?: () => void;
}) {
  const t = useTranslations('partner.form');
  const tChannel = useTranslations('partner.channelTypes');
  const errorMessage = useApiErrorMessage();
  const apply = useApplyPartner();
  const update = useUpdatePartner();
  const isLoading = apply.isLoading || update.isLoading;
  const [requestError, setRequestError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        displayName: z
          .string()
          .trim()
          .min(2, t('validation.displayNameRequired'))
          .max(80, t('validation.displayNameTooLong')),
        bio: z.string().trim().max(500, t('validation.bioTooLong')),
        slug: z
          .string()
          .transform(normalizeSlug)
          .pipe(
            z
              .string()
              .min(PARTNER_SLUG_MIN, t('validation.slugLength'))
              .max(PARTNER_SLUG_MAX, t('validation.slugLength'))
              .regex(PARTNER_SLUG_PATTERN, t('validation.slugFormat')),
          ),
        channels: z
          .array(
            z.object({
              type: z.enum(PARTNER_CHANNEL_TYPES as [PartnerChannelType, ...PartnerChannelType[]]),
              url: z
                .string()
                .trim()
                .max(300, t('validation.channelUrlTooLong'))
                .refine(isHttpUrl, t('validation.channelUrl')),
            }),
          )
          .min(1)
          .max(PARTNER_CHANNELS_MAX),
        audienceDescription: z
          .string()
          .trim()
          .min(3, t('validation.audienceRequired'))
          .max(1000, t('validation.audienceTooLong')),
      }),
    [t],
  );

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PartnerFormData>({
    resolver: zodResolver(schema),
    defaultValues: (() => {
      const source = partner ?? initialValues;
      return {
        displayName: source?.displayName ?? '',
        bio: source?.bio ?? '',
        slug: source?.slug ?? '',
        channels: source?.channels.length
          ? source.channels.map(({ type, url }) => ({ type, url }))
          : [{ type: 'instagram' as const, url: '' }],
        audienceDescription: source?.audienceDescription ?? '',
      };
    })(),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'channels' });

  // Live availability, debounced so a typed name is checked once it settles.
  const typedSlug = normalizeSlug(useWatch({ control, name: 'slug' }) ?? '');
  const [settledSlug, setSettledSlug] = useState(typedSlug);
  useEffect(() => {
    const timer = setTimeout(() => setSettledSlug(typedSlug), 350);
    return () => clearTimeout(timer);
  }, [typedSlug]);
  const slugWellFormed = isWellFormedSlug(settledSlug);
  const availability = useSlugAvailability(
    slugWellFormed && checkSlug ? settledSlug : null,
  );
  const checking =
    checkSlug &&
    isWellFormedSlug(typedSlug) &&
    (typedSlug !== settledSlug || availability.isLoading);
  const unavailable =
    slugWellFormed && availability.data && !availability.data.available;

  const onSubmit = async (data: PartnerFormData) => {
    setRequestError(null);
    // The settled check is the only one the reader saw; refusing on it here
    // keeps the field's message and the refusal the same sentence.
    if (data.slug === settledSlug && unavailable) {
      setError('slug', { message: t('validation.slugUnavailable') });
      return;
    }

    const payload: PartnerApplicationPayload = {
      slug: data.slug,
      displayName: data.displayName.trim(),
      bio: data.bio.trim(),
      channels: data.channels.map(({ type, url }) => ({ type, url: url.trim() })),
      audienceDescription: data.audienceDescription.trim(),
    };

    if (onContinue) {
      onContinue(payload);
      return;
    }

    try {
      const saved = partner
        ? await update.submit(payload)
        : await apply.submit(payload);
      toast.success(
        !partner
          ? t('toast.applied')
          : partner.status === 'rejected'
            ? t('toast.resubmitted')
            : t('toast.saved'),
      );
      onSaved?.(saved);
    } catch (submitError) {
      const code = (submitError as ApiError)?.code;
      if (code === 'partner.slug_taken') {
        setError('slug', { message: errorMessage(submitError) });
        return;
      }
      setRequestError(errorMessage(submitError, t('requestError')));
    }
  };

  const submitLabel = submitLabelOverride ?? (!partner
    ? t('submit')
    : partner.status === 'rejected'
      ? t('resubmit')
      : t('saveChanges'));

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <fieldset disabled={isLoading} className="flex flex-col gap-6">
        <FormSection title={t('sections.about')}>
          <Input
            label={t('displayNameLabel')}
            packageId="partner-display-name"
            placeholder={t('displayNamePlaceholder')}
            autoComplete="nickname"
            error={errors.displayName?.message}
            {...register('displayName')}
          />
          <p className="-mt-2 text-xs leading-5 text-slate-500">
            {t('displayNameHint')}
          </p>
          <Input
            textarea
            rows={3}
            label={t('bioLabel')}
            packageId="partner-bio"
            placeholder={t('bioPlaceholder')}
            error={errors.bio?.message}
            {...register('bio')}
          />
        </FormSection>

        <FormSection title={t('sections.storefront')}>
          <div>
            <Input
              label={t('slugLabel')}
              packageId="partner-slug"
              placeholder={t('slugPlaceholder')}
              dir="ltr"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="text-start"
              aria-describedby="partner-slug-hint partner-slug-status"
              error={errors.slug?.message}
              {...register('slug')}
            />
            <p id="partner-slug-hint" className="mt-1.5 text-xs leading-5 text-slate-500">
              {t('slugHint')}
            </p>
            <div id="partner-slug-status" aria-live="polite" className="mt-2 flex flex-col gap-1.5">
              {typedSlug && (
                <SlugStatus
                  checking={checking}
                  slug={settledSlug}
                  reason={
                    slugWellFormed && availability.data
                      ? availability.data.available
                        ? 'available'
                        : availability.data.reason
                      : undefined
                  }
                />
              )}
              {slugWellFormed && (
                <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
                  {t.rich('addressPreview', {
                    address: () => (
                      <bdi dir="ltr" className="break-all font-semibold text-slate-800">
                        {storefrontAddress(settledSlug)}
                      </bdi>
                    ),
                  })}
                </p>
              )}
            </div>
          </div>
        </FormSection>

        <FormSection title={t('sections.channels')} hint={t('channelsHint')}>
          <ul className="flex flex-col gap-3">
            {fields.map((field, index) => {
              const number = index + 1;
              const urlError = errors.channels?.[index]?.url?.message;
              return (
                <li
                  key={field.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:items-start"
                >
                  <label className="col-span-2 sm:col-span-1">
                    <span className="sr-only">
                      {t('channelTypeLabel', { index: number })}
                    </span>
                    <select className={selectClassName} {...register(`channels.${index}.type`)}>
                      {PARTNER_CHANNEL_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {tChannel(type)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Input
                    aria-label={t('channelUrlLabel', { index: number })}
                    placeholder={t('channelUrlPlaceholder')}
                    type="url"
                    inputMode="url"
                    dir="ltr"
                    className="text-start"
                    error={urlError}
                    {...register(`channels.${index}.url`)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => remove(index)}
                    disabled={fields.length === 1}
                    aria-label={t('removeChannel', { index: number })}
                    className="size-11 !p-0 text-slate-500 hover:text-red-700"
                  >
                    <IconTrash className="size-5" aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append({ type: 'website', url: '' })}
              disabled={fields.length >= PARTNER_CHANNELS_MAX}
              className="gap-1.5"
            >
              <IconPlus className="size-4" aria-hidden />
              {t('addChannel')}
            </Button>
            <span className="text-xs text-slate-500">
              {t('channelsLimit', { max: PARTNER_CHANNELS_MAX })}
            </span>
          </div>
        </FormSection>

        <FormSection title={t('sections.audience')} hint={t('audienceHint')}>
          <Input
            textarea
            rows={4}
            aria-label={t('audienceLabel')}
            packageId="partner-audience"
            placeholder={t('audiencePlaceholder')}
            error={errors.audienceDescription?.message}
            {...register('audienceDescription')}
          />
        </FormSection>

        {requestError && (
          <p
            className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm leading-6 text-red-700"
            role="alert"
          >
            {requestError}
          </p>
        )}

        <div className="flex items-start gap-2 border-t border-line pt-5 text-xs leading-5 text-slate-500">
          <IconShieldCheck className="mt-0.5 size-4 shrink-0 text-primary-700" stroke={1.8} aria-hidden />
          <p>{t('identityNotice')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={isLoading} className="w-full sm:w-auto">
            {isLoading ? t('submitting') : submitLabel}
          </Button>
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isLoading}
              className="w-full sm:w-auto"
            >
              {t('cancel')}
            </Button>
          )}
        </div>
      </fieldset>
    </form>
  );
}

/**
 * One line under the field. Length is left to the hint and to submit-time
 * validation: a name being typed is too short for its first two keystrokes,
 * and warning about that would be noise.
 */
function SlugStatus({
  checking,
  slug,
  reason,
}: {
  checking: boolean;
  /** The settled, normalized value the result belongs to. */
  slug: string;
  /** The server's answer for `slug`, when it has one. */
  reason?: 'available' | 'format' | 'reserved' | 'taken';
}) {
  const t = useTranslations('partner.form.slugStatus');

  if (checking) {
    return (
      <p className="inline-flex items-center gap-1.5 text-[13px] text-slate-500">
        <IconLoader2 className="size-4 animate-spin" aria-hidden />
        {t('checking')}
      </p>
    );
  }
  if ((slug && !PARTNER_SLUG_PATTERN.test(slug)) || reason === 'format') {
    return <StatusLine tone="warning">{t('format')}</StatusLine>;
  }
  if (!reason) return null;
  if (reason === 'available') {
    return <StatusLine tone="success">{t('available')}</StatusLine>;
  }
  return (
    <StatusLine tone="error">
      {reason === 'reserved' ? t('reserved') : t('taken')}
    </StatusLine>
  );
}

function StatusLine({
  tone,
  children,
}: {
  tone: 'success' | 'warning' | 'error';
  children: ReactNode;
}) {
  const Icon = tone === 'success' ? IconCircleCheck : IconAlertTriangle;
  return (
    <p
      className={cn(
        'inline-flex items-start gap-1.5 text-[13px] leading-5',
        tone === 'success' && 'text-emerald-700',
        tone === 'warning' && 'text-amber-700',
        tone === 'error' && 'text-red-700',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

function FormSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h3 className="text-[15px] font-bold text-slate-800">{title}</h3>
        {hint && <p className="mt-1 text-sm leading-6 text-slate-600">{hint}</p>}
      </div>
      {children}
    </section>
  );
}
