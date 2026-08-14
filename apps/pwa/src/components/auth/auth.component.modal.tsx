'use client';

import { useAuth } from '@/components/auth/auth.context.provider';
import { brand } from '@/config/brand.config';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { Button, Input } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  IconAlertCircle,
  IconCheck,
  IconLock,
  IconShieldCheck,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

type PhoneFormData = { phoneNumber: string };
type OtpFormData = { otp: string };
type PendingAction = 'send' | 'verify' | 'resend' | null;
type LoginIntent = 'shared' | 'signup' | 'login';

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/\s/g, '');
}

/** The page-level, two-step OTP form. The filename is retained for stable imports. */
export default function LoginPanel() {
  const t = useTranslations('login');
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    sendOtp,
    verifyOtpAndLogin,
    isAuthenticated,
  } = useAuth();
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [postLoginDestination, setPostLoginDestination] = useState<string | null>(null);

  const requestedIntent = searchParams.get('intent');
  const intent: LoginIntent =
    requestedIntent === 'signup' || requestedIntent === 'login'
      ? requestedIntent
      : 'shared';
  const modeCopy =
    intent === 'signup'
      ? {
          eyebrow: t('modes.signup.eyebrow'),
          title: t('modes.signup.title', { brand: brand.name }),
          intro: t('modes.signup.intro'),
        }
      : intent === 'login'
        ? {
            eyebrow: t('modes.login.eyebrow'),
            title: t('modes.login.title', { brand: brand.name }),
            intro: t('modes.login.intro'),
          }
        : {
            eyebrow: t('modes.shared.eyebrow'),
            title: t('modes.shared.title', { brand: brand.name }),
            intro: t('modes.shared.intro'),
          };

  const phoneSchema = useMemo(
    () =>
      z.object({
        phoneNumber: z
          .string()
          .min(11, { message: t('phone.minError') })
          .regex(/^09\d{9}$/, { message: t('phone.formatError') }),
      }),
    [t],
  );
  const otpSchema = useMemo(
    () =>
      z.object({
        otp: z
          .string()
          .min(4, { message: t('otp.minError') })
          .regex(/^\d+$/, { message: t('otp.formatError') }),
      }),
    [t],
  );

  const {
    register: registerPhone,
    handleSubmit: handlePhoneSubmit,
    formState: { errors: phoneErrors },
  } = useForm<PhoneFormData>({ resolver: zodResolver(phoneSchema) });
  const {
    register: registerOtp,
    handleSubmit: handleOtpSubmit,
    formState: { errors: otpErrors },
    reset: resetOtp,
  } = useForm<OtpFormData>({ resolver: zodResolver(otpSchema) });

  useEffect(() => {
    if (!isAuthenticated) return;

    router.replace(
      postLoginDestination ?? safeRedirectPath(searchParams.get('redirect')) ?? '/dashboard',
    );
  }, [isAuthenticated, postLoginDestination, router, searchParams]);

  const onPhoneSubmit = async (data: PhoneFormData) => {
    const normalizedPhone = normalizeDigits(data.phoneNumber);
    setPendingAction('send');
    setRequestError(null);
    setNotice(null);

    try {
      await sendOtp(normalizedPhone);
      setPhoneNumber(normalizedPhone);
      setStep('otp');
    } catch {
      setRequestError(t('phone.requestError'));
    } finally {
      setPendingAction(null);
    }
  };

  const onOtpSubmit = async (data: OtpFormData) => {
    setPendingAction('verify');
    setRequestError(null);
    setNotice(null);

    try {
      const result = await verifyOtpAndLogin(phoneNumber, normalizeDigits(data.otp));
      setPostLoginDestination(
        safeRedirectPath(searchParams.get('redirect')) ??
          (result.isNewUser ? '/dashboard/agency' : '/dashboard'),
      );
    } catch {
      setRequestError(t('otp.verifyError'));
    } finally {
      setPendingAction(null);
    }
  };

  const handleBackToPhone = () => {
    setStep('phone');
    setNotice(null);
    setRequestError(null);
    resetOtp();
  };

  const handleResendOtp = async () => {
    setPendingAction('resend');
    setRequestError(null);
    setNotice(null);

    try {
      await sendOtp(phoneNumber);
      setNotice(t('otp.resent'));
    } catch {
      setRequestError(t('otp.resendError'));
    } finally {
      setPendingAction(null);
    }
  };

  // The auth context also loads the existing profile on mount. That background
  // check must not block a guest from requesting their first OTP.
  const isBusy = pendingAction !== null;

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(300px,0.9fr)]">
        <div className="flex min-h-[34rem] flex-col justify-center px-5 py-8 sm:px-8 md:px-10 lg:px-12">
          <div className="max-w-md">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-primary-700">
              <IconShieldCheck className="size-4" stroke={1.8} />
              {modeCopy.eyebrow}
            </div>

            <h1 className="mt-3 text-2xl font-black tracking-[-0.025em] text-brand-ink sm:text-[2rem]">
              {step === 'phone' ? modeCopy.title : t('otp.title')}
            </h1>
            <p className="mt-3 text-[13px] leading-7 text-slate-500 sm:text-sm">
              {step === 'phone'
                ? modeCopy.intro
                : t.rich('otp.description', {
                    phoneNumber,
                    phone: (chunks) => (
                      <bdi dir="ltr" className="font-medium text-slate-600">
                        {chunks}
                      </bdi>
                    ),
                  })}
            </p>

            {requestError && (
              <div
                className="mt-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[12px] leading-5 text-rose-700"
                role="alert"
              >
                <IconAlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{requestError}</span>
              </div>
            )}
            {notice && (
              <div
                className="mt-5 flex items-start gap-2 rounded-xl border border-primary-200 bg-primary-50 px-3.5 py-3 text-[12px] leading-5 text-primary-800"
                role="status"
              >
                <IconCheck className="mt-0.5 size-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            {step === 'phone' ? (
              <form
                key="phone-step"
                className="mt-6"
                onSubmit={handlePhoneSubmit(onPhoneSubmit)}
                noValidate
              >
                <Input
                  packageId="login-phone"
                  label={t('phone.label')}
                  placeholder={t('phone.placeholder')}
                  className="text-start tabular-nums"
                  dir="ltr"
                  inputMode="tel"
                  autoComplete="tel"
                  aria-describedby="login-phone-hint"
                  {...registerPhone('phoneNumber', { setValueAs: normalizeDigits })}
                  error={phoneErrors.phoneNumber?.message}
                  disabled={isBusy}
                />
                <p id="login-phone-hint" className="mt-2 text-[11px] text-slate-400">
                  {t('phone.hint')}
                </p>
                <Button
                  variant="primary"
                  type="submit"
                  size="lg"
                  className="mt-5 w-full"
                  disabled={isBusy}
                >
                  {pendingAction === 'send' ? t('phone.submitting') : t('phone.submit')}
                </Button>
              </form>
            ) : (
              <form
                key="otp-step"
                className="mt-6"
                onSubmit={handleOtpSubmit(onOtpSubmit)}
                noValidate
              >
                <Input
                  packageId="login-otp"
                  label={t('otp.label')}
                  placeholder={t('otp.placeholder')}
                  className="text-start tabular-nums tracking-[0.2em]"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  {...registerOtp('otp', { setValueAs: normalizeDigits })}
                  error={otpErrors.otp?.message}
                  disabled={isBusy}
                />
                <Button
                  variant="primary"
                  type="submit"
                  size="lg"
                  className="mt-5 w-full"
                  disabled={isBusy}
                >
                  {pendingAction === 'verify' ? t('otp.submitting') : t('otp.submit')}
                </Button>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    className="rounded-md px-1 py-1 text-[12px] font-semibold text-slate-600 transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    onClick={handleBackToPhone}
                    disabled={isBusy}
                  >
                    {t('otp.changePhone')}
                  </button>
                  <button
                    type="button"
                    className="rounded-md px-1 py-1 text-[12px] font-semibold text-primary-700 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={handleResendOtp}
                    disabled={isBusy}
                  >
                    {pendingAction === 'resend' ? t('otp.resending') : t('otp.resend')}
                  </button>
                </div>
              </form>
            )}

            {step === 'phone' && intent !== 'shared' && (
              <p className="mt-5 text-[12px] text-slate-500">
                {intent === 'signup'
                  ? t('switch.toLoginPrompt')
                  : t('switch.toSignupPrompt')}{' '}
                <Link
                  href={intent === 'signup' ? '/login?intent=login' : '/login?intent=signup'}
                  className="font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  {intent === 'signup'
                    ? t('switch.toLoginAction')
                    : t('switch.toSignupAction')}
                </Link>
              </p>
            )}

            <div className="mt-7 flex items-start gap-2 border-t border-line pt-5 text-[11px] leading-5 text-slate-500">
              <IconLock className="mt-0.5 size-3.5 shrink-0 text-primary-700" stroke={1.8} />
              <p>
                {t('termsPrefix')}
                <Link
                  href="/terms"
                  className="font-semibold text-slate-700 underline decoration-line underline-offset-4 transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  {t('termsLink')}
                </Link>
                {t('termsSuffix')}
              </p>
            </div>
          </div>
        </div>

        <figure className="relative hidden min-h-[34rem] border-s border-line md:block">
          <Image
            src="/images/veravoy.png"
            alt={t('imageAlt')}
            fill
            priority
            sizes="(min-width: 1024px) 420px, 38vw"
            className="object-cover"
          />
        </figure>
      </div>
    </div>
  );
}

function safeRedirectPath(value: string | null) {
  return value?.startsWith('/') && !value.startsWith('//') ? value : null;
}
