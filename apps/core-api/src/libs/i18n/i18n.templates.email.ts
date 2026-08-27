import { AppLocale, resolveLocale } from './i18n.constants';
import {
  SmsContent,
  SmsTemplate,
  SmsTemplateParams,
} from './i18n.templates.sms';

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

/* -------------------------------------------------------------------------- */
/* Escalation emails                                                          */
/* -------------------------------------------------------------------------- */

/**
 * The off-platform copy for a notified event, when the recipient has an
 * address. Email replaced SMS as the escalation channel (founder decision
 * 2026-08-27), and it is keyed by {@link SmsTemplate} on purpose: the template
 * enum and its params are already the contract every escalating call site
 * passes, so the channel can change without a call site changing with it. The
 * `Sms*` names now cover both channels and are due a rename;
 * `docs/engine/notifications.md` records that debt.
 */
type EscalationTemplate = Exclude<SmsTemplate, SmsTemplate.OTP>;

/**
 * What one escalation says, before it is a subject and two bodies.
 *
 * Templates declare copy, not markup, so the plain-text and HTML parts cannot
 * drift apart or one of them be forgotten — a client that receives no
 * `text/plain` part shows nothing.
 */
interface EscalationCopy {
  subject: string;
  /** The sentence, then at most one line of context. */
  paragraphs: string[];
  /** Label for the link to the destination the event declares. */
  action: string;
}

type EscalationCatalog = {
  [T in EscalationTemplate]: Record<
    AppLocale,
    (params: SmsTemplateParams[T]) => EscalationCopy
  >;
};

const ESCALATION_TEMPLATES: EscalationCatalog = {
  [SmsTemplate.AGENCY_INVITATION]: {
    fa: ({ agencyName }) => ({
      subject: `دعوت به پنل آژانس «${agencyName}»`,
      paragraphs: [
        `شما به پنل آژانس «${agencyName}» دعوت شده‌اید.`,
        'برای پیوستن، وارد پنل شوید.',
      ],
      action: 'ورود به پنل',
    }),
    en: ({ agencyName }) => ({
      subject: `You have been invited to “${agencyName}”`,
      paragraphs: [
        `You have been invited to the “${agencyName}” agency panel.`,
        'Sign in to the panel to join.',
      ],
      action: 'Open the panel',
    }),
  },
  [SmsTemplate.AGENCY_OWNERSHIP_TRANSFERRED]: {
    fa: ({ agencyName }) => ({
      subject: `مالکیت آژانس «${agencyName}» به شما منتقل شد`,
      paragraphs: [
        `مالکیت آژانس «${agencyName}» به شما منتقل شد.`,
        'از این پس مدیریت اعضا و تنظیمات آژانس بر عهدهٔ شماست.',
      ],
      action: 'مدیریت اعضا',
    }),
    en: ({ agencyName }) => ({
      subject: `Ownership of “${agencyName}” transferred to you`,
      paragraphs: [
        `Ownership of the “${agencyName}” agency has been transferred to you.`,
        'You now manage its members and settings.',
      ],
      action: 'Manage members',
    }),
  },
  [SmsTemplate.AGENCY_ACTIVATED]: {
    fa: ({ agencyName }) => ({
      subject: `آژانس «${agencyName}» فعال شد`,
      paragraphs: [
        `آژانس «${agencyName}» فعال شد.`,
        'حالا می‌توانید تورها و تقویم انتشار را مدیریت کنید.',
      ],
      action: 'ورود به پنل',
    }),
    en: ({ agencyName }) => ({
      subject: `“${agencyName}” is now active`,
      paragraphs: [
        `The “${agencyName}” agency is now active.`,
        'You can now manage tours and the publishing calendar.',
      ],
      action: 'Open the panel',
    }),
  },
  [SmsTemplate.AGENCY_SUSPENDED]: {
    fa: ({ agencyName, reason }) => ({
      subject: `دسترسی آژانس «${agencyName}» موقتاً متوقف شد`,
      paragraphs: [
        `دسترسی آژانس «${agencyName}» موقتاً متوقف شد.`,
        `دلیل: ${reason}`,
      ],
      action: 'مشاهدهٔ وضعیت آژانس',
    }),
    en: ({ agencyName, reason }) => ({
      subject: `Access for “${agencyName}” has been suspended`,
      paragraphs: [
        `Access for the “${agencyName}” agency has been suspended.`,
        `Reason: ${reason}`,
      ],
      action: 'View agency status',
    }),
  },
  [SmsTemplate.SCHEDULED_POST_FAILED]: {
    fa: () => ({
      subject: 'انتشار پست برنامه‌ریزی‌شدهٔ شما انجام نشد',
      paragraphs: [
        'انتشار پست برنامه‌ریزی‌شدهٔ شما در اینستاگرام انجام نشد.',
        'برای دیدن دلیل و تلاش دوباره به تقویم انتشار مراجعه کنید.',
      ],
      action: 'تقویم انتشار',
    }),
    en: () => ({
      subject: 'Your scheduled Instagram post was not published',
      paragraphs: [
        'Your scheduled Instagram post could not be published.',
        'Open the publishing calendar to see why and try again.',
      ],
      action: 'Open the calendar',
    }),
  },
};

/**
 * Agency names and suspension reasons are typed by people. They reach this
 * catalog as raw strings and are written into markup here, so they are escaped
 * here — the OTP template above interpolates generated digits and needs none.
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Turn declared copy into the two bodies.
 *
 * Deliberately plain: no logo, no marketing and no unsubscribe footer. Every
 * message in the escalation tier is transactional and consequential, and an
 * unsubscribe link on "your access has been suspended" is an offer the product
 * cannot honour.
 */
function renderEscalationCopy(
  copy: EscalationCopy,
  locale: AppLocale,
  link?: string,
): RenderedEmail {
  const rtl = locale === 'fa';
  const font = rtl ? 'Tahoma, Arial, sans-serif' : 'Arial, sans-serif';

  const text = [
    ...copy.paragraphs,
    ...(link ? [`${copy.action}: ${link}`] : []),
  ].join('\n\n');

  const body = copy.paragraphs
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join('');

  const action = link
    ? `<p><a href="${escapeHtml(link)}">${escapeHtml(copy.action)}</a></p>`
    : '';

  const html =
    `<html dir="${rtl ? 'rtl' : 'ltr'}" lang="${rtl ? 'fa' : 'en'}">` +
    `<body style="font-family: ${font}; text-align: ${
      rtl ? 'right' : 'left'
    };">` +
    `${body}${action}</body></html>`;

  return { subject: copy.subject, text, html };
}

/**
 * Render the escalation email for a notified event.
 *
 * Takes the same `{ template, params }` value the call site already hands the
 * notifier, so choosing email over SMS stays a dispatcher decision. `link` is
 * the event's destination as an absolute URL — a mail client has no origin to
 * resolve `/dashboard` against.
 */
export function renderEscalationEmail(
  content: SmsContent,
  locale: string | null | undefined,
  link?: string,
): RenderedEmail {
  const resolved = resolveLocale(locale);

  // OTP is in `SmsTemplate` but is not an escalation: it is sent directly by
  // `AuthService`, which owns its own template above. Reuse that one rather
  // than keeping a second copy of the same sentence.
  if (content.template === SmsTemplate.OTP) {
    return EMAIL_TEMPLATES[EmailTemplate.OTP][resolved](content.params);
  }

  const render = ESCALATION_TEMPLATES[content.template][resolved] as (
    params: SmsContent['params'],
  ) => EscalationCopy;

  return renderEscalationCopy(render(content.params), resolved, link);
}

/**
 * The escalation body for a call site that escalates without an `sms`
 * template — the same fallback SMS has, which sends the English `message` as
 * written. Email needs one thing SMS does not, a subject, so it is taken from
 * the message's first sentence.
 */
export function renderFallbackEmail(
  message: string,
  link?: string,
): RenderedEmail {
  const [firstSentence] = message.split(/(?<=\.)\s/);
  const subject = (firstSentence ?? message).replace(/\.$/, '').slice(0, 120);

  return renderEscalationCopy(
    { subject, paragraphs: [message], action: 'Open the panel' },
    'en',
    link,
  );
}
