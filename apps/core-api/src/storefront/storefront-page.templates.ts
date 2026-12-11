import { AppLocale } from 'src/libs/i18n/i18n.constants';
import {
  StorefrontBlock,
  StorefrontPageData,
  StorefrontPageRoot,
} from './storefront-page.validator';

/**
 * Starting page documents a partner picks from (E10-6). Data owned by the API,
 * in the same shape a saved page has, so a template is never anything the
 * validator would refuse (`storefront-page.validator.spec.ts` checks both).
 *
 * The copy is neutral placeholder text in the language the template is applied
 * in, and claims nothing the storefront's fixed disclosure does not already
 * say. Tour facts are never in it: the grid reads them live.
 */
export const STOREFRONT_TEMPLATE_IDS = ['featured', 'personal'] as const;
export type StorefrontTemplateId = (typeof STOREFRONT_TEMPLATE_IDS)[number];

/** What an approved partner without a saved page is shown. */
export const DEFAULT_STOREFRONT_TEMPLATE: StorefrontTemplateId = 'featured';

interface TemplateCopy {
  heroSubtitle: string;
  featuredHeading: string;
  faq: { question: string; answer: string }[];
  personalIntro: string;
  personalHeading: string;
}

const COPY: Record<AppLocale, TemplateCopy> = {
  fa: {
    heroSubtitle: 'تورهایی که برای سفر بعدی شما انتخاب کرده‌ام.',
    featuredHeading: 'تورهای منتخب',
    faq: [
      {
        question: 'تور را چه کسی برگزار می‌کند؟',
        answer: 'هر تور را آژانسی برگزار می‌کند که نامش روی همان تور آمده است.',
      },
      {
        question: 'رزرو و پرداخت کجا انجام می‌شود؟',
        answer: 'رزرو، پرداخت و پشتیبانی با مونو است.',
      },
      {
        question: 'قیمت و تاریخ تورها به‌روز است؟',
        answer:
          'بله. قیمت و تاریخ هر تور هنگام باز شدن صفحه از مونو خوانده می‌شود.',
      },
    ],
    personalIntro:
      'این صفحه را برای معرفی تورهایی ساخته‌ام که خودم پیشنهاد می‌کنم. هر تور را آژانس برگزارکننده اجرا می‌کند و رزرو آن در مونو انجام می‌شود.',
    personalHeading: 'تورهای پیشنهادی من',
  },
  en: {
    heroSubtitle: 'Tours I have picked for your next trip.',
    featuredHeading: 'Selected tours',
    faq: [
      {
        question: 'Who runs the tour?',
        answer: 'Each tour is run by the agency named on it.',
      },
      {
        question: 'Where do I book and pay?',
        answer: 'Booking, payment and support are handled by monno.',
      },
      {
        question: 'Are prices and dates up to date?',
        answer:
          'Yes. Each tour’s price and dates are read from monno when the page opens.',
      },
    ],
    personalIntro:
      'I made this page to share tours I recommend. Each tour is run by its agency, and booking happens on monno.',
    personalHeading: 'Tours I recommend',
  },
};

export function isStorefrontTemplateId(
  value: unknown,
): value is StorefrontTemplateId {
  return STOREFRONT_TEMPLATE_IDS.includes(value as StorefrontTemplateId);
}

/**
 * Template `id` filled for one partner. `root` carries the theme and logo the
 * partner already chose, and `heroImageAssetKey` their cover photo, so
 * switching templates never resets them. A template without a Hero has
 * nowhere to put the photo.
 */
export function buildStorefrontTemplate(
  id: StorefrontTemplateId,
  locale: AppLocale,
  partner: { displayName: string },
  root: StorefrontPageRoot,
  heroImageAssetKey?: string,
): StorefrontPageData {
  const copy = COPY[locale];
  const content: StorefrontBlock[] =
    id === 'featured'
      ? [
          {
            type: 'Hero',
            props: {
              id: 'hero-1',
              title: partner.displayName,
              subtitle: copy.heroSubtitle,
              ...(heroImageAssetKey
                ? { imageAssetKey: heroImageAssetKey }
                : {}),
            },
          },
          {
            type: 'TourGrid',
            props: {
              id: 'tour-grid-1',
              heading: copy.featuredHeading,
              maxItems: 12,
              showFilters: true,
            },
          },
          {
            type: 'Faq',
            props: {
              id: 'faq-1',
              items: copy.faq.map((item) => ({ ...item })),
            },
          },
        ]
      : [
          { type: 'PartnerProfile', props: { id: 'partner-profile-1' } },
          {
            type: 'RichText',
            props: {
              id: 'rich-text-1',
              doc: {
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: copy.personalIntro }],
                  },
                ],
              },
            },
          },
          {
            type: 'TourGrid',
            props: {
              id: 'tour-grid-1',
              heading: copy.personalHeading,
              maxItems: 12,
              showFilters: false,
            },
          },
        ];

  return { root: { props: { ...root } }, content };
}
