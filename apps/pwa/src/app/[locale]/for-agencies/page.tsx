import { RootLayout } from '@/components/layout/layout.component.root';
import { FaqSection } from '@/components/marketing/marketing.component.faq';
import {
  defaultLocale,
  locales,
  type LocalePageProps,
} from '@/i18n/i18n.config';
import { Link } from '@/i18n/i18n.navigation';
import {
  IconCheck,
  IconMessageChatbot,
  IconShieldCheck,
  IconSparkles,
} from '@tabler/icons-react';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { AgencyInquiryForm } from './agency-inquiry.component.form';

const badgeKeys = ['officialApi', 'noPassword', 'neutralListing'] as const;
const availableFeatureKeys = ['listing'] as const;
const featurePointKeys = ['first', 'second', 'third'] as const;
const stepKeys = ['account', 'connect', 'publish'] as const;
const safetyPointKeys = [
  'officialApi',
  'noPassword',
  'accountBinding',
  'visibleResult',
] as const;
const faqKeys = ['password', 'accountSafety', 'listingCost', 'workflow'] as const;

const featureIcons: Record<'listing' | 'agent', React.ReactNode> = {
  listing: <IconSparkles className="size-6" stroke={1.6} aria-hidden />,
  agent: <IconMessageChatbot className="size-6" stroke={1.6} aria-hidden />,
};

export async function generateMetadata({
  params,
}: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agencyLanding.meta' });

  return {
    title: t('title'),
    description: t('description'),
    alternates: {
      canonical: locale === defaultLocale ? '/for-agencies' : `/${locale}/for-agencies`,
      languages: Object.fromEntries(
        locales.map((current) => [
          current,
          current === defaultLocale
            ? '/for-agencies'
            : `/${current}/for-agencies`,
        ]),
      ),
    },
  };
}

/** B2B page for agencies evaluating the built suite and its gated next stage. */
export default function ForAgenciesPage() {
  return (
    <RootLayout>
      <Hero />
      <Features />
      <HowItWorks />
      <Safety />
      <AgencyFaq />
      <InquirySection />
    </RootLayout>
  );
}

/** A direct, open entry that keeps the agency's decision ahead of decoration. */
function Hero() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="border-b border-line bg-white py-10 sm:py-14">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-primary-700">
            <IconSparkles size={14} aria-hidden />
            {t('hero.eyebrow')}
          </span>

          <h1 className="mt-3 max-w-2xl text-2xl font-black leading-[1.25] tracking-[-0.03em] text-brand-ink sm:text-[2rem]">
            {t('hero.heading')}
          </h1>

          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-600">
            {t('hero.body')}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Link
              href="/login?intent=signup"
              className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-ink transition-colors hover:bg-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('hero.primaryCta')}
            </Link>
            <a
              href="#agency-inquiry"
              className="inline-flex items-center justify-center rounded-lg border border-line bg-white px-5 py-2.5 font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('hero.secondaryCta')}
            </a>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            {t('hero.primaryHint')}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {t('hero.returningPrompt')}{' '}
            <Link
              href="/login?intent=login"
              className="font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('hero.returningCta')}
            </Link>
          </p>
        </div>

        <ul className="mt-8 grid gap-2.5 border-t ites border-line pt-5 sm:grid-cols-3">
          {badgeKeys.map((key) => (
            <li key={key} className="flex items-center justify-center gap-2 text-xs text-slate-600">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <IconCheck size={13} aria-hidden />
              </span>
              {t(`hero.badges.${key}`)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Features() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="bg-canvas py-12 sm:py-16">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <div className="max-w-2xl">
          <h2 className="text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]">
            {t('features.heading')}
          </h2>
          <p className="mt-3 text-sm leading-7 text-slate-600">
            {t('features.body')}
          </p>
        </div>

        <div className="mt-7 grid gap-4 lg:grid-cols-1">
          {availableFeatureKeys.map((key) => (
            <article
              key={key}
              className="flex flex-col rounded-2xl border border-line bg-white p-5 sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                  {featureIcons[key]}
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-emerald-600/10">
                  {t(`features.items.${key}.status`)}
                </span>
              </div>
              <h3 className="mt-4 text-[15px] font-bold text-slate-900">
                {t(`features.items.${key}.title`)}
              </h3>
              <p className="mt-2 text-xs leading-6 text-slate-600">
                {t(`features.items.${key}.body`)}
              </p>
              <ul className="mt-4 space-y-2 border-t border-line pt-4">
                {featurePointKeys.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2 text-[11.5px] leading-5 text-slate-600"
                  >
                    <IconCheck
                      size={14}
                      className="mt-0.5 shrink-0 text-emerald-500"
                      aria-hidden
                    />
                    {t(`features.items.${key}.points.${point}`)}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <aside className="mt-4 flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-5 sm:flex-row sm:items-start">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 ring-1 ring-amber-200">
            {featureIcons.agent}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-bold text-slate-900">
                {t('features.items.agent.title')}
              </h3>
              <span className="rounded-full bg-white px-2.5 py-1 text-[10.5px] font-semibold text-amber-700 ring-1 ring-amber-200">
                {t('features.items.agent.status')}
              </span>
            </div>
            <p className="mt-2 max-w-3xl text-xs leading-6 text-slate-600">
              {t('features.items.agent.body')}
            </p>
            {/* An existing member lands on the request page; anyone else goes
                through the normal login and agency setup and comes back. */}
            <Link
              href="/dashboard/features/instagram"
              className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('features.items.agent.cta')}
            </Link>
          </div>
        </aside>
      </div>
    </section>
  );
}

function HowItWorks() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="bg-white py-12 sm:py-16">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 md:px-8">
        <h2 className="text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]">
          {t('steps.heading')}
        </h2>

        <ol className="mt-7 grid gap-4 md:grid-cols-3">
          {stepKeys.map((key, index) => (
            <li key={key} className="flex gap-3 rounded-2xl border border-line p-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-[13px] font-bold text-primary-ink">
                {t('steps.number', { number: index + 1 })}
              </span>
              <div>
                <h3 className="text-[14px] font-bold text-slate-900">
                  {t(`steps.items.${key}.title`)}
                </h3>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  {t(`steps.items.${key}.body`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Safety() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="border-y border-primary-200 bg-primary-50 py-12 sm:py-16">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 md:px-8">
        <div className="grid gap-8 lg:grid-cols-1">
          <div>
            <h2 className="flex items-start gap-2.5 text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]">
              <IconShieldCheck
                className="mt-0.5 size-7 shrink-0 text-primary-700"
                stroke={1.6}
                aria-hidden
              />
              {t('safety.heading')}
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-600">
              {t('safety.body')}
            </p>
          </div>

          <ul className="space-y-3 rounded-2xl border border-line bg-white p-5">
            {safetyPointKeys.map((key) => (
              <li
                key={key}
                className="flex items-start gap-2.5 text-[12.5px] leading-6 text-slate-700"
              >
                <IconCheck
                  size={15}
                  className="mt-0.5 shrink-0 text-primary-700"
                  aria-hidden
                />
                {t(`safety.points.${key}`)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function AgencyFaq() {
  const t = useTranslations('agencyLanding');
  const items = faqKeys.map((key) => ({
    q: t(`faq.items.${key}.question`),
    a: t(`faq.items.${key}.answer`),
  }));

  return (
    <FaqSection
      heading={t('faq.heading')}
      subheading={t('faq.body')}
      items={items}
    />
  );
}

function InquirySection() {
  const t = useTranslations('agencyLanding.inquiry');

  return (
    <section
      id="agency-inquiry"
      className="scroll-mt-20 border-t border-line bg-canvas py-12 sm:py-16"
    >
      <div className="container mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 md:px-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-12">
        <div className="lg:pt-5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-primary-700">
            <IconMessageChatbot className="size-4" stroke={1.8} aria-hidden />
            {t('eyebrow')}
          </span>
          <h2 className="mt-3 text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]">
            {t('heading')}
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-7 text-slate-600">
            {t('body')}
          </p>
        </div>

        <AgencyInquiryForm />
      </div>
    </section>
  );
}
