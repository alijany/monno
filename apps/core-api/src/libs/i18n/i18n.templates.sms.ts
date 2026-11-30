import { AppLocale, resolveLocale } from './i18n.constants';

/**
 * Every sentence this backend renders itself.
 *
 * SMS is the one path where the language cannot be decided by the reader's
 * browser: there is no request, no `Accept-Language` and no URL prefix — only a
 * phone number. So the copy lives here rather than in the PWA catalogs, and it
 * is the *only* backend-rendered copy. In-app notification bodies are rendered
 * client-side from `event` + `metadata`, and HTTP errors travel as codes.
 *
 * This is a map, not a framework. Two languages, a handful of strings, no
 * runtime dependency.
 */
export enum SmsTemplate {
  OTP = 'otp',
  AGENCY_INVITATION = 'agency_invitation',
  AGENCY_OWNERSHIP_TRANSFERRED = 'agency_ownership_transferred',
  AGENCY_ACTIVATED = 'agency_activated',
  AGENCY_SUSPENDED = 'agency_suspended',
  SCHEDULED_POST_FAILED = 'scheduled_post_failed',
  TOUR_ORDER_CONFIRMED = 'tour_order_confirmed',
  TOUR_ORDER_DECLINED = 'tour_order_declined',
  TOUR_ORDER_PAID = 'tour_order_paid',
  TOUR_ORDER_FINAL_CONFIRMED = 'tour_order_final_confirmed',
  TOUR_ORDER_REFUND_PENDING = 'tour_order_refund_pending',
  TOUR_ORDER_REFUNDED = 'tour_order_refunded',
}

/** What each template interpolates. */
export interface SmsTemplateParams {
  [SmsTemplate.OTP]: { otp: string };
  [SmsTemplate.AGENCY_INVITATION]: { agencyName: string };
  [SmsTemplate.AGENCY_OWNERSHIP_TRANSFERRED]: { agencyName: string };
  [SmsTemplate.AGENCY_ACTIVATED]: { agencyName: string };
  [SmsTemplate.AGENCY_SUSPENDED]: { agencyName: string; reason: string };
  [SmsTemplate.SCHEDULED_POST_FAILED]: Record<string, never>;
  /** `deadline` is an ISO instant; `url` the absolute order page. */
  [SmsTemplate.TOUR_ORDER_CONFIRMED]: {
    reference: string;
    amountMinor: number;
    deadline: string;
    url: string;
  };
  [SmsTemplate.TOUR_ORDER_DECLINED]: { reference: string; url: string };
  /** `awaitingAgency`: an immediate booking the agency still has to confirm. */
  [SmsTemplate.TOUR_ORDER_PAID]: {
    reference: string;
    amountMinor: number;
    awaitingAgency: boolean;
    url: string;
  };
  [SmsTemplate.TOUR_ORDER_FINAL_CONFIRMED]: { reference: string; url: string };
  [SmsTemplate.TOUR_ORDER_REFUND_PENDING]: {
    reference: string;
    amountMinor: number;
    url: string;
  };
  [SmsTemplate.TOUR_ORDER_REFUNDED]: {
    reference: string;
    amountMinor: number;
    transferReference: string;
    url: string;
  };
}

/**
 * Money and time in a traveler's SMS. Toman has no minor unit; the deadline
 * reads in Tehran time, the zone every departure here is sold in, with the
 * Persian calendar for `fa`.
 */
export function formatSmsToman(amount: number, locale: AppLocale): string {
  return new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US').format(
    amount,
  );
}

export function formatSmsDeadline(iso: string, locale: AppLocale): string {
  return new Intl.DateTimeFormat(
    locale === 'fa' ? 'fa-IR-u-ca-persian' : 'en-GB',
    {
      timeZone: 'Asia/Tehran',
      dateStyle: 'medium',
      timeStyle: 'short',
    },
  ).format(new Date(iso));
}

/**
 * A template and the values it needs, as one value a caller can hand around.
 *
 * Written as a distributed union so the params are checked against the template
 * beside them: `{ template: AGENCY_SUSPENDED, params: { agencyName } }` does not
 * compile without its `reason`.
 */
export type SmsContent = {
  [T in SmsTemplate]: { template: T; params: SmsTemplateParams[T] };
}[SmsTemplate];

type SmsCatalog = {
  [T in SmsTemplate]: Record<
    AppLocale,
    (params: SmsTemplateParams[T]) => string
  >;
};

/**
 * The Persian wording is the wording these messages have always had. Changing
 * it is a copy decision, not a translation one — an SMS costs money and cannot
 * be un-sent.
 */
const SMS_TEMPLATES: SmsCatalog = {
  [SmsTemplate.OTP]: {
    fa: ({ otp }) => `رمز یکبار مصرف شما: ${otp}`,
    en: ({ otp }) => `Your one-time password: ${otp}`,
  },
  [SmsTemplate.AGENCY_INVITATION]: {
    fa: ({ agencyName }) =>
      `شما به پنل آژانس «${agencyName}» دعوت شده‌اید. برای پیوستن، با همین شماره وارد شوید.`,
    en: ({ agencyName }) =>
      `You have been invited to the “${agencyName}” agency panel. Sign in with this number to join.`,
  },
  [SmsTemplate.AGENCY_OWNERSHIP_TRANSFERRED]: {
    fa: ({ agencyName }) => `مالکیت آژانس «${agencyName}» به شما منتقل شد.`,
    en: ({ agencyName }) =>
      `Ownership of the “${agencyName}” agency has been transferred to you.`,
  },
  [SmsTemplate.AGENCY_ACTIVATED]: {
    fa: ({ agencyName }) =>
      `آژانس «${agencyName}» فعال شد. حالا می‌توانید تورها و تقویم انتشار را مدیریت کنید.`,
    en: ({ agencyName }) =>
      `The “${agencyName}” agency is now active. You can manage tours and the publishing calendar.`,
  },
  [SmsTemplate.AGENCY_SUSPENDED]: {
    fa: ({ agencyName, reason }) =>
      `دسترسی آژانس «${agencyName}» موقتاً متوقف شد. دلیل: ${reason}`,
    en: ({ agencyName, reason }) =>
      `Access for the “${agencyName}” agency has been suspended. Reason: ${reason}`,
  },
  [SmsTemplate.SCHEDULED_POST_FAILED]: {
    fa: () =>
      'انتشار پست برنامه‌ریزی‌شدهٔ شما در اینستاگرام انجام نشد. برای دیدن دلیل و تلاش دوباره به تقویم انتشار مراجعه کنید.',
    en: () =>
      'Your scheduled Instagram post could not be published. Open the publishing calendar to see why and try again.',
  },
  [SmsTemplate.TOUR_ORDER_CONFIRMED]: {
    fa: ({ reference, amountMinor, deadline, url }) =>
      `رزرو ${reference} تأیید شد. مبلغ: ${formatSmsToman(
        amountMinor,
        'fa',
      )} تومان. مهلت پرداخت: ${formatSmsDeadline(
        deadline,
        'fa',
      )}. پیگیری: ${url}`,
    en: ({ reference, amountMinor, deadline, url }) =>
      `Booking ${reference} is confirmed. Amount: ${formatSmsToman(
        amountMinor,
        'en',
      )} toman. Pay by ${formatSmsDeadline(
        deadline,
        'en',
      )} (Tehran time). Details: ${url}`,
  },
  [SmsTemplate.TOUR_ORDER_DECLINED]: {
    fa: ({ reference, url }) =>
      `آژانس نتوانست رزرو ${reference} را تأیید کند. جزئیات: ${url}`,
    en: ({ reference, url }) =>
      `The agency could not confirm booking ${reference}. Details: ${url}`,
  },
  [SmsTemplate.TOUR_ORDER_PAID]: {
    fa: ({ reference, amountMinor, awaitingAgency, url }) =>
      `پرداخت ${formatSmsToman(
        amountMinor,
        'fa',
      )} تومان برای رزرو ${reference} انجام شد.${
        awaitingAgency
          ? ' منتظر تأیید نهایی آژانس بمانید؛ اگر تأیید نشود کل مبلغ بازگردانده می‌شود.'
          : ' رزرو شما قطعی است.'
      } رسید: ${url}`,
    en: ({ reference, amountMinor, awaitingAgency, url }) =>
      `Payment of ${formatSmsToman(
        amountMinor,
        'en',
      )} toman for booking ${reference} received.${
        awaitingAgency
          ? ' The agency will now confirm it; if it does not, you get a full refund.'
          : ' Your booking is confirmed.'
      } Receipt: ${url}`,
  },
  [SmsTemplate.TOUR_ORDER_FINAL_CONFIRMED]: {
    fa: ({ reference, url }) =>
      `آژانس رزرو ${reference} را به‌طور نهایی تأیید کرد. جزئیات: ${url}`,
    en: ({ reference, url }) =>
      `The agency confirmed booking ${reference}. It is final. Details: ${url}`,
  },
  [SmsTemplate.TOUR_ORDER_REFUND_PENDING]: {
    fa: ({ reference, amountMinor, url }) =>
      `رزرو ${reference} از سوی آژانس تأیید نشد. کل مبلغ (${formatSmsToman(
        amountMinor,
        'fa',
      )} تومان) به شما بازگردانده می‌شود و پشتیبانی برای آن با شما تماس می‌گیرد. پیگیری: ${url}`,
    en: ({ reference, amountMinor, url }) =>
      `Booking ${reference} was not confirmed by the agency. Your full ${formatSmsToman(
        amountMinor,
        'en',
      )} toman will be refunded; support will contact you about it. Details: ${url}`,
  },
  [SmsTemplate.TOUR_ORDER_REFUNDED]: {
    fa: ({ reference, amountMinor, transferReference, url }) =>
      `مبلغ ${formatSmsToman(
        amountMinor,
        'fa',
      )} تومان رزرو ${reference} بازگردانده شد. شمارهٔ پیگیری واریز: ${transferReference}. جزئیات: ${url}`,
    en: ({ reference, amountMinor, transferReference, url }) =>
      `${formatSmsToman(
        amountMinor,
        'en',
      )} toman for booking ${reference} has been refunded. Transfer reference: ${transferReference}. Details: ${url}`,
  },
};

/**
 * Render one SMS body. An unknown or absent locale renders Persian rather than
 * failing: a message in the wrong language still arrives, an exception here
 * would lose a login.
 */
export function renderSms<T extends SmsTemplate>(
  template: T,
  locale: string | null | undefined,
  params: SmsTemplateParams[T],
): string {
  return SMS_TEMPLATES[template][resolveLocale(locale)](params);
}

/**
 * Render a caller-supplied `{ template, params }` pair. The union has already
 * paired the two correctly at the call site; the cast is only because
 * TypeScript cannot carry that pairing through an index lookup.
 */
export function renderSmsContent(
  content: SmsContent,
  locale: string | null | undefined,
): string {
  const render = SMS_TEMPLATES[content.template][resolveLocale(locale)] as (
    params: SmsContent['params'],
  ) => string;

  return render(content.params);
}
