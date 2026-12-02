import { RootLayout } from '@/components/layout/layout.component.root';
import { FaqSection } from '@/components/marketing/marketing.component.faq';
import { Link } from '@/i18n/i18n.navigation';
import {
  defaultLocale,
  servedLocales,
  type LocalePageProps,
} from '@/i18n/i18n.config';
import {
  IconArrowLeft,
  IconClockCheck,
  IconListDetails,
  IconPhoneCall,
  IconSearch,
  IconShieldCheck,
} from '@tabler/icons-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

const stepKeys = ['search', 'review', 'contact'] as const;
const principleKeys = ['freshness', 'unknowns', 'direct'] as const;
const faqKeys = ['reservation', 'cost', 'freshness', 'unknownPrice'] as const;

const stepIcons: Record<(typeof stepKeys)[number], React.ReactNode> = {
  search: <IconSearch className="size-6" stroke={1.6} />,
  review: <IconListDetails className="size-6" stroke={1.6} />,
  contact: <IconPhoneCall className="size-6" stroke={1.6} />,
};

const principleIcons: Record<
  (typeof principleKeys)[number],
  React.ReactNode
> = {
  freshness: <IconClockCheck className="size-6" stroke={1.6} />,
  unknowns: <IconShieldCheck className="size-6" stroke={1.6} />,
  direct: <IconPhoneCall className="size-6" stroke={1.6} />,
};

export async function generateMetadata({
  params,
}: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'about.meta' });

  return {
    title: t('title'),
    description: t('description'),
    alternates: {
      canonical: locale === defaultLocale ? '/about' : `/${locale}/about`,
      languages: Object.fromEntries(
        servedLocales.map((current) => [
          current,
          current === defaultLocale ? '/about' : `/${current}/about`,
        ]),
      ),
    },
  };
}

/** Traveler-only explanation of the directory's role, limits, and trust model. */
export default async function AboutPage({ params }: LocalePageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'about' });
  const faqItems = faqKeys.map((key) => ({
    q: t(`faq.items.${key}.question`),
    a: t(`faq.items.${key}.answer`),
  }));

  return (
    <RootLayout>
      <section className="border-b border-line py-10 sm:py-14">
        <div className="container mx-auto max-w-4xl px-4 text-center sm:px-6 md:px-8">
          <span className="text-[11px] font-bold text-primary-700">
            {t('hero.eyebrow')}
          </span>
          <h1 className="mx-auto mt-3 max-w-3xl text-[2rem] font-black leading-[1.2] tracking-[-0.035em] text-brand-ink sm:text-[2.75rem]">
            {t('hero.heading')}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-[13px] leading-7 text-slate-600 sm:text-[15px]">
            {t('hero.body')}
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-[13px] font-semibold text-primary-ink transition-colors hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t('hero.cta')}
            <IconArrowLeft className="size-4 ltr:rotate-180" />
          </Link>
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <div className="max-w-2xl">
            <h2 className="text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]">
              {t('howItWorks.heading')}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500 sm:text-[15px]">
              {t('howItWorks.body')}
            </p>
          </div>
          <ol className="mt-7 grid gap-4 md:grid-cols-3">
            {stepKeys.map((key, index) => (
              <li
                key={key}
                className="rounded-2xl border border-line bg-white p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                    {stepIcons[key]}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-300">
                    {t('howItWorks.stepNumber', { number: index + 1 })}
                  </span>
                </div>
                <h3 className="mt-4 text-[15px] font-bold text-slate-900">
                  {t(`howItWorks.steps.${key}.title`)}
                </h3>
                <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                  {t(`howItWorks.steps.${key}.body`)}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-canvas py-12 sm:py-16">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <div className="max-w-2xl">
            <h2 className="text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]">
              {t('principles.heading')}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500 sm:text-[15px]">
              {t('principles.body')}
            </p>
          </div>
          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {principleKeys.map((key) => (
              <article
                key={key}
                className="rounded-2xl border border-line bg-white p-5"
              >
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                  {principleIcons[key]}
                </span>
                <h3 className="mt-4 text-[15px] font-bold text-slate-900">
                  {t(`principles.items.${key}.title`)}
                </h3>
                <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                  {t(`principles.items.${key}.body`)}
                </p>
              </article>
            ))}
          </div>

          <div className="mt-7 rounded-2xl border border-primary-200 bg-primary-50 p-5 sm:p-6">
            <h3 className="text-[14px] font-bold text-brand-ink">
              {t('directoryRole.heading')}
            </h3>
            <p className="mt-2 max-w-4xl text-[12px] leading-relaxed text-slate-600">
              {t('directoryRole.body')}
            </p>
          </div>
        </div>
      </section>

      <FaqSection
        heading={t('faq.heading')}
        subheading={t('faq.body')}
        items={faqItems}
      />
    </RootLayout>
  );
}
