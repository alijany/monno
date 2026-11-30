import { AppLocale, resolveLocale } from './i18n.constants';
import {
  formatSmsDeadline,
  formatSmsToman,
  SmsContent,
  SmsTemplate,
  SmsTemplateParams,
} from './i18n.templates.sms';
import { renderTransactionalEmailHtml } from './i18n.email.layout';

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
      subject: 'کد ورود به Veravoy',
      text: `کد ورود شما: ${otp}\n\nاین کد تا ۵ دقیقه معتبر است. اگر شما درخواست ورود نداده‌اید، این ایمیل را نادیده بگیرید.`,
      html: renderTransactionalEmailHtml({
        locale: 'fa',
        subject: 'کد ورود به Veravoy',
        preheader: 'کد ورود شما تا ۵ دقیقه معتبر است.',
        paragraphs: [
          'برای ورود به حساب، کد زیر را در صفحهٔ ورود وارد کنید.',
          'این کد تا ۵ دقیقه معتبر است. اگر شما درخواست ورود نداده‌اید، این ایمیل را نادیده بگیرید.',
        ],
        code: otp,
      }),
    }),
    en: ({ otp }) => ({
      subject: 'Your Veravoy sign-in code',
      text: `Your sign-in code: ${otp}\n\nThis code is valid for 5 minutes. If you did not request a sign-in, ignore this email.`,
      html: renderTransactionalEmailHtml({
        locale: 'en',
        subject: 'Your Veravoy sign-in code',
        preheader: 'Your sign-in code is valid for 5 minutes.',
        paragraphs: [
          'Enter the code below on the sign-in screen.',
          'This code is valid for 5 minutes. If you did not request a sign-in, ignore this email.',
        ],
        code: otp,
      }),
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
  [SmsTemplate.TOUR_ORDER_CONFIRMED]: {
    fa: ({ reference, amountMinor, deadline }) => ({
      subject: `رزرو ${reference} تأیید شد`,
      paragraphs: [
        `آژانس رزرو ${reference} را با مبلغ ${formatSmsToman(
          amountMinor,
          'fa',
        )} تومان تأیید کرد.`,
        `مهلت پرداخت: ${formatSmsDeadline(deadline, 'fa')}`,
      ],
      action: 'مشاهدهٔ رزرو',
    }),
    en: ({ reference, amountMinor, deadline }) => ({
      subject: `Booking ${reference} is confirmed`,
      paragraphs: [
        `The agency confirmed booking ${reference} for ${formatSmsToman(
          amountMinor,
          'en',
        )} toman.`,
        `Pay by ${formatSmsDeadline(deadline, 'en')} (Tehran time).`,
      ],
      action: 'View booking',
    }),
  },
  [SmsTemplate.TOUR_ORDER_DECLINED]: {
    fa: ({ reference }) => ({
      subject: `رزرو ${reference} تأیید نشد`,
      paragraphs: [
        `آژانس نتوانست رزرو ${reference} را تأیید کند.`,
        'دلیل و راه‌های پیگیری در صفحهٔ رزرو آمده است.',
      ],
      action: 'مشاهدهٔ رزرو',
    }),
    en: ({ reference }) => ({
      subject: `Booking ${reference} was not confirmed`,
      paragraphs: [
        `The agency could not confirm booking ${reference}.`,
        'The reason and how to follow up are on the booking page.',
      ],
      action: 'View booking',
    }),
  },
  [SmsTemplate.TOUR_ORDER_PAID]: {
    fa: ({ reference, amountMinor, awaitingAgency }) => ({
      subject: `پرداخت رزرو ${reference} انجام شد`,
      paragraphs: [
        `پرداخت ${formatSmsToman(
          amountMinor,
          'fa',
        )} تومان برای رزرو ${reference} تأیید شد.`,
        awaitingAgency
          ? 'آژانس باید رزرو را به‌طور نهایی تأیید کند. اگر تأیید نکند یا مهلتش بگذرد، کل مبلغ بازگردانده می‌شود.'
          : 'رزرو شما قطعی است. رسید در صفحهٔ رزرو است.',
      ],
      action: 'مشاهدهٔ رسید',
    }),
    en: ({ reference, amountMinor, awaitingAgency }) => ({
      subject: `Payment received for booking ${reference}`,
      paragraphs: [
        `Your payment of ${formatSmsToman(
          amountMinor,
          'en',
        )} toman for booking ${reference} is confirmed.`,
        awaitingAgency
          ? 'The agency now confirms the booking. If it declines or does not answer in time, you get a full refund.'
          : 'Your booking is confirmed. The receipt is on the booking page.',
      ],
      action: 'View receipt',
    }),
  },
  [SmsTemplate.TOUR_ORDER_FINAL_CONFIRMED]: {
    fa: ({ reference }) => ({
      subject: `رزرو ${reference} قطعی شد`,
      paragraphs: [`آژانس رزرو ${reference} را به‌طور نهایی تأیید کرد.`],
      action: 'مشاهدهٔ رزرو',
    }),
    en: ({ reference }) => ({
      subject: `Booking ${reference} is final`,
      paragraphs: [`The agency confirmed booking ${reference}. It is final.`],
      action: 'View booking',
    }),
  },
  [SmsTemplate.TOUR_ORDER_REFUND_PENDING]: {
    fa: ({ reference, amountMinor }) => ({
      subject: `بازپرداخت رزرو ${reference}`,
      paragraphs: [
        `آژانس رزرو ${reference} را تأیید نکرد.`,
        `کل مبلغ (${formatSmsToman(
          amountMinor,
          'fa',
        )} تومان) به شما بازگردانده می‌شود. پشتیبانی برای دریافت حساب مقصد با شما تماس می‌گیرد.`,
      ],
      action: 'پیگیری بازپرداخت',
    }),
    en: ({ reference, amountMinor }) => ({
      subject: `Refund for booking ${reference}`,
      paragraphs: [
        `The agency did not confirm booking ${reference}.`,
        `Your full ${formatSmsToman(
          amountMinor,
          'en',
        )} toman will be refunded. Support will contact you for the account to send it to.`,
      ],
      action: 'Follow the refund',
    }),
  },
  [SmsTemplate.TOUR_ORDER_REFUNDED]: {
    fa: ({ reference, amountMinor, transferReference }) => ({
      subject: `رزرو ${reference} بازپرداخت شد`,
      paragraphs: [
        `مبلغ ${formatSmsToman(
          amountMinor,
          'fa',
        )} تومان رزرو ${reference} به شما واریز شد.`,
        `شمارهٔ پیگیری واریز: ${transferReference}`,
      ],
      action: 'مشاهدهٔ رزرو',
    }),
    en: ({ reference, amountMinor, transferReference }) => ({
      subject: `Booking ${reference} refunded`,
      paragraphs: [
        `${formatSmsToman(
          amountMinor,
          'en',
        )} toman for booking ${reference} has been transferred to you.`,
        `Transfer reference: ${transferReference}`,
      ],
      action: 'View booking',
    }),
  },
};

/**
 * Turn declared copy into the two bodies.
 *
 * Every message in the escalation tier is transactional and consequential, so
 * the shared shell adds product identity and delivery context but no marketing
 * or unsubscribe link that the product cannot honour.
 */
function renderEscalationCopy(
  copy: EscalationCopy,
  locale: AppLocale,
  link?: string,
): RenderedEmail {
  const text = [
    ...copy.paragraphs,
    ...(link ? [`${copy.action}: ${link}`] : []),
  ].join('\n\n');

  const html = renderTransactionalEmailHtml({
    locale,
    subject: copy.subject,
    preheader: copy.paragraphs[0] ?? copy.subject,
    paragraphs: copy.paragraphs,
    action: link ? { label: copy.action, url: link } : undefined,
  });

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
