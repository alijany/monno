'use client';

import { requestGoogleAuthorizeUrl } from '@/components/auth/auth.api.client';
import { isActivePlatformRole, Role } from '@/components/auth/auth.constants.roles';
import { useAuth } from '@/components/auth/auth.context.provider';
import { fetchMyPartner } from '@/app/[locale]/dashboard/partner/partner.api';
import { brand } from '@/config/brand.config';
import { smsEnabled } from '@/config/features.config';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Link, useRouter } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, isInternationalPhone, PhoneInput } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  IconAlertCircle,
  IconCheck,
} from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

type PhoneFormData = { phoneNumber: string };
type EmailFormData = { email: string };
type OtpFormData = { otp: string };
type PendingAction = 'send' | 'verify' | 'resend' | 'google' | null;
type LoginIntent = 'shared' | 'signup' | 'login' | 'agency' | 'partner' | 'traveler';
/** Which identity the visitor is signing in with. Phone is the default. */
type Channel = 'phone' | 'email';
/**
 * A deployment with no SMS provider offers email alone — there is no way to
 * deliver a code to a number, and the API refuses the endpoint outright.
 */
const CHANNELS: Channel[] = smsEnabled ? ['phone', 'email'] : ['email'];

/**
 * The callback's machine-readable outcome, worded here. Anything unrecognised
 * — including a code from a newer API than this build — falls back to the
 * generic failure rather than rendering a raw key.
 */
function googleErrorKey(code: string | null) {
  switch (code) {
    case 'denied':
      return 'google.errors.denied' as const;
    case 'invalid_state':
      return 'google.errors.invalidState' as const;
    case 'email_unverified':
      return 'google.errors.emailUnverified' as const;
    default:
      return 'google.errors.failed' as const;
  }
}

/** Full-width pill actions; the submit button is the card's only coral fill. */
const ACTION = 'min-h-12 w-full rounded-full text-base font-bold lg:px-6';

/**
 * Who a signed-out visitor is, read from the page that sent them here, so a
 * traveler or a sales partner is not greeted as an agency. Profile and
 * notifications belong to every account.
 */
function intentForRedirect(path: string | null): LoginIntent {
  if (!path) return 'shared';
  if (/^\/(tours|orders|payments)(\/|\?|$)/.test(path)) return 'traveler';
  if (/^\/dashboard\/partner(\/|\?|$)/.test(path)) return 'partner';
  if (/^\/dashboard\/(profile|notifications)(\/|\?|$)/.test(path)) return 'shared';
  return /^\/dashboard(\/|\?|$)/.test(path) ? 'agency' : 'shared';
}

/** Where an account lands when nothing it clicked says otherwise. */
async function landingPath(isAdmin: boolean, hasAgency: boolean) {
  if (isAdmin) return '/dashboard/agencies';
  if (hasAgency) return '/dashboard';
  try {
    const { partner } = await fetchMyPartner();
    if (partner?.status === 'approved') return '/dashboard/partner';
  } catch {
    // Unknown is not a reason to strand a signed-in visitor on this page.
  }
  return '/orders';
}

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/\s/g, '');
}

/** The page-level, two-step OTP form. The filename is retained for stable imports. */
export default function LoginPanel() {
  const t = useTranslations('login');
  const errorMessage = useApiErrorMessage();
  const locale = useLocale();
  const localizedBrandName = locale === 'fa' ? brand.nameFa : brand.nameEn;
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    sendOtp,
    verifyOtpAndLogin,
    sendEmailOtp,
    verifyEmailOtpAndLogin,
    completeGoogleSignIn,
    isAuthenticated,
    user,
    agencyMemberships,
    setSelectedRole,
  } = useAuth();
  const [step, setStep] = useState<'identifier' | 'otp'>('identifier');
  const [channel, setChannel] = useState<Channel>(CHANNELS[0]);
  // The identifier the code was actually sent to — a normalised phone number or
  // an address. One field rather than two, because from the code step on there
  // is only ever one of them in play, and `channel` says which.
  const [identifier, setIdentifier] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [isNewUser, setIsNewUser] = useState(false);
  // The handoff code is spent on first read, so a second run of the effect —
  // React's development double-invoke, or a re-render while it is in flight —
  // would report an expired session over a sign-in that actually succeeded.
  const googleSessionClaimed = useRef(false);

  const requestedIntent = searchParams.get('intent');
  const redirect = safeRedirectPath(searchParams.get('redirect'));
  const intent: LoginIntent =
    requestedIntent === 'signup' || requestedIntent === 'login'
      ? requestedIntent
      : intentForRedirect(redirect);
  const modeCopy = {
    eyebrow: t(`modes.${intent}.eyebrow`),
    title: t(`modes.${intent}.title`, { brand: localizedBrandName }),
    intro: t(`modes.${intent}.intro`),
  };

  const phoneSchema = useMemo(
    () =>
      z.object({
        phoneNumber: z.string().refine(isInternationalPhone, {
          message: t('phone.formatError'),
        }),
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
    control: phoneControl,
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

    if (redirect) {
      router.replace(redirect);
      return;
    }
    if (intent === 'signup' || intent === 'login') {
      router.replace(isNewUser ? '/dashboard/agency' : '/dashboard');
      return;
    }

    const adminRole = user?.roles?.find(
      (role) => isActivePlatformRole(role) && role.role === Role.ADMIN,
    );
    // The sidebar follows the selected role, so an account that also holds
    // `user` must not open the admin queue with a menu that hides it.
    if (adminRole) setSelectedRole(adminRole);

    let cancelled = false;
    landingPath(!!adminRole, agencyMemberships.length > 0).then((path) => {
      if (!cancelled) router.replace(path);
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, redirect, intent, isNewUser, user, agencyMemberships, setSelectedRole, router]);

  // The last step of the Google round trip: the API callback already minted the
  // session and sent the browser back here holding a single-use code for it.
  const googleSession = searchParams.get('google_session');
  const googleErrorCode = searchParams.get('google_error');
  const googleErrorMessage = googleErrorCode ? t(googleErrorKey(googleErrorCode)) : null;

  useEffect(() => {
    if (!googleSession || googleSessionClaimed.current) return;

    googleSessionClaimed.current = true;
    setPendingAction('google');
    setRequestError(null);

    completeGoogleSignIn(googleSession)
      .then((result) => setIsNewUser(result.isNewUser))
      .catch(() => setRequestError(t('google.errors.expired')))
      .finally(() => setPendingAction(null));
  }, [googleSession, completeGoogleSignIn, t]);

  const handleGoogleSignIn = async () => {
    setPendingAction('google');
    setRequestError(null);
    setNotice(null);

    try {
      const { url } = await requestGoogleAuthorizeUrl({
        locale,
        // Only `redirect` survives the round trip to Google, so an agency's
        // intent has to travel as a destination.
        redirect:
          redirect ??
          (intent === 'signup'
            ? '/dashboard/agency'
            : intent === 'login'
              ? '/dashboard'
              : undefined),
      });

      // A full-page navigation, never a fetch or a popup: the consent screen is
      // Google's own page. `pendingAction` is deliberately left set — this tab
      // is leaving, and clearing it would flash the idle button on the way out.
      window.location.assign(url);
    } catch (err) {
      // The API's own reason first: a deployment with no Google client answers
      // `auth.google.unavailable`, and "please try again" is wrong advice for
      // something that will never succeed here.
      setRequestError(errorMessage(err, t('google.requestError')));
      setPendingAction(null);
    }
  };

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
      setIsNewUser(result.isNewUser);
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
    <div className="mx-auto w-full max-w-[28rem] rounded-3xl border border-line bg-white px-5 py-7 shadow-lift sm:px-8 sm:py-9">
      <div className="flex flex-col items-center text-center">
        <Image src="/icon.svg" alt="" width={48} height={48} />
        <p className="mt-4 text-[13px] font-semibold text-slate-600">
          {modeCopy.eyebrow}
        </p>
        <h1 className="mt-1 text-2xl font-black leading-snug tracking-[-0.025em] text-brand-ink">
          {step === 'identifier'
            ? modeCopy.title
            : channel === 'email'
              ? t('otp.titleEmail')
              : t('otp.title')}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {step === 'identifier'
            ? modeCopy.intro
            : channel === 'email'
              ? t.rich('otp.descriptionEmail', {
                  email: identifier,
                  // An address is Latin text inside a Persian sentence: without
                  // its own direction the surrounding RTL run reorders it.
                  address: (chunks) => (
                    <bdi dir="ltr" className="font-bold text-brand-ink">
                      {chunks}
                    </bdi>
                  ),
                })
              : t.rich('otp.description', {
                  phoneNumber: identifier,
                  phone: (chunks) => (
                    <bdi dir="ltr" className="font-bold text-brand-ink">
                      {chunks}
                    </bdi>
                  ),
                })}
        </p>
      </div>

      {(requestError ?? googleErrorMessage) && (
        <div
          className="mt-5 flex items-start gap-2 rounded-2xl bg-red-50 px-4 py-3 text-[13px] leading-6 text-red-700 ring-1 ring-red-100"
          role="alert"
        >
          <IconAlertCircle className="mt-1 size-4 shrink-0" aria-hidden />
          <span>{requestError ?? googleErrorMessage}</span>
        </div>
      )}
      {notice && (
        <div
          className="mt-5 flex items-start gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-[13px] leading-6 text-emerald-700 ring-1 ring-emerald-100"
          role="status"
        >
          <IconCheck className="mt-1 size-4 shrink-0" aria-hidden />
          <span>{notice}</span>
        </div>
      )}

      {step === 'identifier' && CHANNELS.length > 1 && (
        <fieldset className="mt-6">
          <legend className="sr-only">{t('channel.groupLabel')}</legend>
          <div className="grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1">
            {CHANNELS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={channel === option}
                onClick={() => handleChannelChange(option)}
                disabled={isBusy}
                className={cn(
                  'min-h-11 rounded-full px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
                  channel === option
                    ? 'bg-white text-brand-ink ring-1 ring-line'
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
          className="mt-5"
          onSubmit={handleEmailSubmit(onEmailSubmit)}
          noValidate
        >
          <Input
            packageId="login-email"
            label={t('email.label')}
            placeholder={t('email.placeholder')}
            containerClassName="text-[13px]"
            className="py-3 text-start text-base"
            dir="ltr"
            type="email"
            inputMode="email"
            autoComplete="email"
            aria-describedby="login-email-hint"
            {...registerEmail('email')}
            error={emailErrors.email?.message}
            disabled={isBusy}
          />
          <p id="login-email-hint" className="mt-2 text-xs leading-5 text-slate-600">
            {t('email.hint')}
          </p>
          <Button
            variant="primary"
            type="submit"
            className={cn(ACTION, 'mt-5')}
            disabled={isBusy}
          >
            {pendingAction === 'send' ? t('email.submitting') : t('email.submit')}
          </Button>
        </form>
      ) : step === 'identifier' ? (
        <form
          key="phone-step"
          className="mt-5"
          onSubmit={handlePhoneSubmit(onPhoneSubmit)}
          noValidate
        >
          <Controller
            name="phoneNumber"
            control={phoneControl}
            defaultValue=""
            render={({ field }) => (
              <PhoneInput
                id="login-phone"
                className="min-h-12 [&_.PhoneInputInput]:text-base"
                label={t('phone.label')}
                aria-describedby="login-phone-hint"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={phoneErrors.phoneNumber?.message}
                disabled={isBusy}
              />
            )}
          />
          <p id="login-phone-hint" className="mt-2 text-xs leading-5 text-slate-600">
            {t('phone.hint')}
          </p>
          <Button
            variant="primary"
            type="submit"
            className={cn(ACTION, 'mt-5')}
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
            containerClassName="text-[13px]"
            className="py-3 text-center text-xl font-bold tabular-nums tracking-[0.3em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal"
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
            className={cn(ACTION, 'mt-5')}
            disabled={isBusy}
          >
            {pendingAction === 'verify' ? t('otp.submitting') : t('otp.submit')}
          </Button>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2">
            <button
              type="button"
              className="min-h-11 rounded-full px-2 text-[13px] font-semibold text-slate-600 transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              onClick={handleBackToIdentifier}
              disabled={isBusy}
            >
              {channel === 'email' ? t('otp.changeEmail') : t('otp.changePhone')}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-full px-2 text-[13px] font-semibold text-primary-700 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={handleResendOtp}
              disabled={isBusy}
            >
              {pendingAction === 'resend' ? t('otp.resending') : t('otp.resend')}
            </button>
          </div>
        </form>
      )}

      {/* After the form (Airbnb's order): the phone is the default way in,
          and one filled button keeps the next step obvious. */}
      {step === 'identifier' && (
        <div className="mt-6">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-[13px] text-slate-600">
              {t('google.divider')}
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
          <Button
            variant="white"
            type="button"
            className={cn(ACTION, 'mt-5 gap-2.5')}
            onClick={handleGoogleSignIn}
            disabled={isBusy}
          >
            <GoogleMark />
            {pendingAction === 'google' ? t('google.submitting') : t('google.submit')}
          </Button>
        </div>
      )}

      {/* Someone invited to this workspace may have been told to expect a
          phone sign-in that is not on offer here. Collapsed, because it
          answers a question only they are asking. */}
      {step === 'identifier' && !smsEnabled && (
        <details className="mt-5 rounded-2xl bg-surface-soft px-4 py-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-slate-600 transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            {t('phoneUnavailable.summary')}
          </summary>
          <p className="mt-2 text-[13px] leading-6 text-slate-600">
            {t('phoneUnavailable.body')}
          </p>
        </details>
      )}

      {step === 'identifier' && (intent === 'signup' || intent === 'login') && (
        <p className="mt-6 text-center text-[13px] text-slate-600">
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

      {step === 'identifier' && intent === 'shared' && (
        <p className="mt-6 text-center text-[13px] text-slate-600">
          {t('switch.agencyPrompt')}{' '}
          <Link
            href="/login?intent=signup"
            className="font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t('switch.toSignupAction')}
          </Link>
        </p>
      )}

      <div className="mt-6 text-center text-xs leading-5 text-slate-600">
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
  );
}

/**
 * Google's four-colour mark, inline rather than an asset: the brand guidelines
 * require these exact colours, and the button must render before any network
 * request the sign-in depends on.
 */
function GoogleMark() {
  return (
    <svg className="size-[18px] shrink-0" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.46 3.44 1.35l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}

/**
 * Only a same-site relative path may be a post-login destination. `//host`
 * and `/\host` are protocol-relative to a browser, and control characters can
 * smuggle either past a prefix check, so the value is also resolved against a
 * throwaway origin and must stay on it.
 */
function safeRedirectPath(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  // A backslash or any control character: never part of a path we issue.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const base = 'https://same-site.invalid';
    return new URL(value, base).origin === base ? value : null;
  } catch {
    return null;
  }
}
