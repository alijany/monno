'use client';

import { useAuth } from '@/components/auth/auth.context.provider';
import { brand } from '@/config/brand.config';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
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
type EmailFormData = { email: string };
type OtpFormData = { otp: string };
type PendingAction = 'send' | 'verify' | 'resend' | null;
type LoginIntent = 'shared' | 'signup' | 'login';
/** Which identity the visitor is signing in with. Phone is the default. */
type Channel = 'phone' | 'email';
const CHANNELS: Channel[] = ['phone', 'email'];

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
    sendEmailOtp,
    verifyEmailOtpAndLogin,
    isAuthenticated,
  } = useAuth();
  const [step, setStep] = useState<'identifier' | 'otp'>('identifier');
  const [channel, setChannel] = useState<Channel>('phone');
  // The identifier the code was actually sent to — a normalised phone number or
  // an address. One field rather than two, because from the code step on there
  // is only ever one of them in play, and `channel` says which.
  const [identifier, setIdentifier] = useState('');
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
  const emailSchema = useMemo(
    () =>
      z.object({
        email: z.string().email({ message: t('email.formatError') }),
      }),
    [t],
  );
  // Each channel validates its own code length: the email code is six digits,
  // the phone code four, and neither may accept the other's.
  const otpSchema = useMemo(
    () =>
      channel === 'email'
        ? z.object({
            otp: z
              .string()
              .length(6, { message: t('otp.minErrorEmail') })
              .regex(/^\d+$/, { message: t('otp.formatError') }),
          })
        : z.object({
            otp: z
              .string()
              .length(4, { message: t('otp.minError') })
              .regex(/^\d+$/, { message: t('otp.formatError') }),
          }),
    [t, channel],
  );

  const {
    register: registerPhone,
    handleSubmit: handlePhoneSubmit,
    formState: { errors: phoneErrors },
    reset: resetPhone,
  } = useForm<PhoneFormData>({ resolver: zodResolver(phoneSchema) });
  const {
    register: registerEmail,
    handleSubmit: handleEmailSubmit,
    formState: { errors: emailErrors },
    reset: resetEmail,
  } = useForm<EmailFormData>({ resolver: zodResolver(emailSchema) });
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
      setIdentifier(normalizedPhone);
      setStep('otp');
    } catch {
      setRequestError(t('phone.requestError'));
    } finally {
      setPendingAction(null);
    }
  };

  // Deliberately not run through `normalizeDigits`: it strips whitespace and
  // rewrites Persian numerals, neither of which an address wants.
  const onEmailSubmit = async (data: EmailFormData) => {
    const email = data.email.trim();
    setPendingAction('send');
    setRequestError(null);
    setNotice(null);

    try {
      await sendEmailOtp(email);
      setIdentifier(email);
      setStep('otp');
    } catch {
      setRequestError(t('email.requestError'));
    } finally {
      setPendingAction(null);
    }
  };

  /**
   * Switching channel returns to a clean identifier step. The forms are reset
   * so a half-typed number does not sit behind the email field, and any error
   * or notice belongs to the channel that is being left.
   */
  const handleChannelChange = (next: Channel) => {
    if (next === channel) return;

    setChannel(next);
    setStep('identifier');
    setNotice(null);
    setRequestError(null);
    resetPhone();
    resetEmail();
    resetOtp();
  };

  const onOtpSubmit = async (data: OtpFormData) => {
    setPendingAction('verify');
    setRequestError(null);
    setNotice(null);

    try {
      const otp = normalizeDigits(data.otp);
      const result =
        channel === 'email'
          ? await verifyEmailOtpAndLogin(identifier, otp)
          : await verifyOtpAndLogin(identifier, otp);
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

  const handleBackToIdentifier = () => {
    setStep('identifier');
    setNotice(null);
    setRequestError(null);
    resetOtp();
  };

  const handleResendOtp = async () => {
    setPendingAction('resend');
    setRequestError(null);
    setNotice(null);

    try {
      if (channel === 'email') await sendEmailOtp(identifier);
      else await sendOtp(identifier);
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
              {step === 'identifier'
                ? modeCopy.title
                : channel === 'email'
                  ? t('otp.titleEmail')
                  : t('otp.title')}
            </h1>
            <p className="mt-3 text-[13px] leading-7 text-slate-500 sm:text-sm">
              {step === 'identifier'
                ? modeCopy.intro
                : channel === 'email'
                  ? t.rich('otp.descriptionEmail', {
                      email: identifier,
                      // An address is Latin text inside a Persian sentence: without
                      // its own direction the surrounding RTL run reorders it.
                      address: (chunks) => (
                        <bdi dir="ltr" className="font-medium text-slate-600">
                          {chunks}
                        </bdi>
                      ),
                    })
                  : t.rich('otp.description', {
                      phoneNumber: identifier,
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

            {step === 'identifier' && (
              <fieldset className="mt-6">
                <legend className="sr-only">{t('channel.groupLabel')}</legend>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-canvas p-1">
                  {CHANNELS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={channel === option}
                      onClick={() => handleChannelChange(option)}
                      disabled={isBusy}
                      className={cn(
                        'rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
                        channel === option
                          ? 'bg-primary text-primary-ink shadow-sm'
                          : 'text-slate-600 hover:text-brand-ink',
                      )}
                    >
                      {t(`channel.${option}`)}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {step === 'identifier' && channel === 'email' ? (
              <form
                key="email-step"
                className="mt-4"
                onSubmit={handleEmailSubmit(onEmailSubmit)}
                noValidate
              >
                <Input
                  packageId="login-email"
                  label={t('email.label')}
                  placeholder={t('email.placeholder')}
                  className="text-start"
                  dir="ltr"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  aria-describedby="login-email-hint"
                  {...registerEmail('email')}
                  error={emailErrors.email?.message}
                  disabled={isBusy}
                />
                <p id="login-email-hint" className="mt-2 text-[11px] text-slate-400">
                  {t('email.hint')}
                </p>
                <Button
                  variant="primary"
                  type="submit"
                  size="lg"
                  className="mt-5 w-full"
                  disabled={isBusy}
                >
                  {pendingAction === 'send' ? t('email.submitting') : t('email.submit')}
                </Button>
              </form>
            ) : step === 'identifier' ? (
              <form
                key="phone-step"
                className="mt-4"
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
                  placeholder={
                    channel === 'email' ? t('otp.placeholderEmail') : t('otp.placeholder')
                  }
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
                    onClick={handleBackToIdentifier}
                    disabled={isBusy}
                  >
                    {channel === 'email' ? t('otp.changeEmail') : t('otp.changePhone')}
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

            {step === 'identifier' && intent !== 'shared' && (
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
