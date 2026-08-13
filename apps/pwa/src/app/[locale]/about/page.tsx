import { RootLayout } from '@/components/layout/layout.component.root';
import { FaqSection } from '@/components/marketing/marketing.component.faq';
import { Link } from '@/i18n/i18n.navigation';
import {
  defaultLocale,
  locales,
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
        locales.map((current) => [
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
      <section className="relative overflow-hidden pb-16 pt-14 sm:pb-20 sm:pt-20">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_-5%,rgba(1,107,255,0.14),transparent_55%),radial-gradient(circle_at_12%_8%,rgba(244,63,94,0.08),transparent_50%)]"
        />
        <div className="container relative mx-auto max-w-4xl px-4 text-center sm:px-6 md:px-8">
          <span className="inline-flex rounded-full border border-slate-200 bg-white/70 px-3 py-1 text-[11px] text-slate-600 backdrop-blur">
            {t('hero.eyebrow')}
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-black leading-tight text-slate-900 sm:text-5xl">
            {t('hero.heading')}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-[13px] leading-relaxed text-slate-600 sm:text-base">
            {t('hero.body')}
          </p>
          <Link
            href="/"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-[13px] font-semibold text-white shadow-lg shadow-primary/25 transition hover:brightness-110"
          >
            {t('hero.cta')}
            <IconArrowLeft className="size-4 ltr:rotate-180" />
          </Link>
        </div>
      </section>

      <section className="bg-white py-14 sm:py-20">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <div className="max-w-2xl">
            <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
              {t('howItWorks.heading')}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500 sm:text-[15px]">
              {t('howItWorks.body')}
            </p>
          </div>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {stepKeys.map((key, index) => (
              <li
                key={key}
                className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_18px_45px_-35px_rgba(15,23,42,0.5)]"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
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

      <section className="bg-slate-50 py-14 sm:py-20">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <div className="max-w-2xl">
            <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
              {t('principles.heading')}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500 sm:text-[15px]">
              {t('principles.body')}
            </p>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {principleKeys.map((key) => (
              <article
                key={key}
                className="rounded-3xl border border-slate-200/70 bg-white p-6"
              >
                <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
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

          <div className="mt-8 rounded-3xl border border-primary/15 bg-primary/[0.05] p-5 sm:p-6">
            <h3 className="text-[14px] font-bold text-slate-900">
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
