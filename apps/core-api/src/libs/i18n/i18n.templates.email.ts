import { AppLocale, resolveLocale } from './i18n.constants';

/**
 * Every sentence this backend sends by email.
 *
 * The second backend-rendered catalog, and it exists for the same reason as
 * `i18n.templates.sms.ts`: an out-of-band message has no request, no
 * `Accept-Language` and no URL prefix to negotiate a language from — only an
 * address. What email adds is a **subject**, which SMS has no equivalent for,
 * and an HTML body beside the plain-text one. Every template must supply both
 * bodies: a text-only client that receives no `text/plain` part shows nothing.
 */
export enum EmailTemplate {
  OTP = 'otp',
}

/** What each template interpolates. */
export interface EmailTemplateParams {
  [EmailTemplate.OTP]: { otp: string };
}

/** One rendered message, ready to hand to the transport. */
export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

/**
 * A template and the values it needs, as one value a caller can hand around.
 * Written as a distributed union so params are checked against the template
 * beside them — see the same construction in `i18n.templates.sms.ts`.
 */
export type EmailContent = {
  [T in EmailTemplate]: { template: T; params: EmailTemplateParams[T] };
}[EmailTemplate];

type EmailCatalog = {
  [T in EmailTemplate]: Record<
    AppLocale,
    (params: EmailTemplateParams[T]) => RenderedEmail
  >;
};

/**
 * Persian bodies carry `dir="rtl"` and `lang="fa"` on the root element: a mail
 * client has no page around the message to inherit direction from.
 */
const EMAIL_TEMPLATES: EmailCatalog = {
  [EmailTemplate.OTP]: {
    fa: ({ otp }) => ({
      subject: `کد ورود شما: ${otp}`,
      text: `رمز یکبار مصرف شما: ${otp}\n\nاین کد تا ۵ دقیقه معتبر است. اگر شما درخواست ورود نداده‌اید، این پیام را نادیده بگیرید.`,
      html: `<html dir="rtl" lang="fa"><body style="font-family: Tahoma, Arial, sans-serif; text-align: right;"><p>رمز یکبار مصرف شما:</p><p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${otp}</p><p>این کد تا ۵ دقیقه معتبر است. اگر شما درخواست ورود نداده‌اید، این پیام را نادیده بگیرید.</p></body></html>`,
    }),
    en: ({ otp }) => ({
      subject: `Your sign-in code: ${otp}`,
      text: `Your one-time password: ${otp}\n\nThis code is valid for 5 minutes. If you did not request a sign-in, ignore this message.`,
      html: `<html dir="ltr" lang="en"><body style="font-family: Arial, sans-serif;"><p>Your one-time password:</p><p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${otp}</p><p>This code is valid for 5 minutes. If you did not request a sign-in, ignore this message.</p></body></html>`,
    }),
  },
};

/**
 * Render one email. An unknown or absent locale renders Persian rather than
 * failing: a message in the wrong language still arrives, an exception here
 * would lose a login.
 */
export function renderEmail<T extends EmailTemplate>(
  template: T,
  locale: string | null | undefined,
  params: EmailTemplateParams[T],
): RenderedEmail {
  return EMAIL_TEMPLATES[template][resolveLocale(locale)](params);
}

/**
 * Render a caller-supplied `{ template, params }` pair. The union has already
 * paired the two correctly at the call site; the cast is only because
 * TypeScript cannot carry that pairing through an index lookup.
 */
export function renderEmailContent(
  content: EmailContent,
  locale: string | null | undefined,
): RenderedEmail {
  const render = EMAIL_TEMPLATES[content.template][resolveLocale(locale)] as (
    params: EmailContent['params'],
  ) => RenderedEmail;

  return render(content.params);
}
