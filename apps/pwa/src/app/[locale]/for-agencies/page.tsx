import { RootLayout } from '@/components/layout/layout.component.root';
import { FaqSection } from '@/components/marketing/marketing.component.faq';
import { brand } from '@/config/brand.config';
import {
  defaultLocale,
  locales,
  type LocalePageProps,
} from '@/i18n/i18n.config';
import { Link } from '@/i18n/i18n.navigation';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconBrandInstagram,
  IconCalendarTime,
  IconCheck,
  IconMessageChatbot,
  IconShieldCheck,
  IconSparkles,
} from '@tabler/icons-react';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';

const badgeKeys = ['officialApi', 'noPassword', 'neutralListing'] as const;
const problemKeys = ['publishing', 'tourData', 'messages'] as const;
const featureKeys = ['planner', 'listing', 'agent'] as const;
const featurePointKeys = ['first', 'second', 'third'] as const;
const stepKeys = ['account', 'connect', 'publish'] as const;
const safetyPointKeys = ['officialApi', 'noPassword', 'accountBinding', 'visibleResult'] as const;
const faqKeys = ['password', 'accountSafety', 'availableNow', 'messageAssistant', 'listingCost', 'workflow'] as const;

const featureIcons: Record<(typeof featureKeys)[number], React.ReactNode> = {
  planner: <IconCalendarTime className="size-6" stroke={1.6} />,
  listing: <IconSparkles className="size-6" stroke={1.6} />,
  agent: <IconMessageChatbot className="size-6" stroke={1.6} />,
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
      <Problem />
      <Features />
      <HowItWorks />
      <Safety />
      <AgencyFaq />
      <FinalCta />
    </RootLayout>
  );
}

/** Uses the same calm, contained entry pattern as the traveler directory. */
function Hero() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="relative overflow-hidden pb-14 pt-4 sm:pb-20 sm:pt-8">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(circle_at_82%_0%,rgba(1,107,255,0.09),transparent_55%),radial-gradient(circle_at_12%_20%,rgba(244,63,94,0.07),transparent_50%)]"
      />
      <div className="container relative mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 px-5 pb-6 pt-8 shadow-[0_24px_70px_-45px_rgba(15,23,42,0.45)] backdrop-blur sm:rounded-[2rem] sm:px-10 sm:pb-8 sm:pt-10">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-medium text-rose-600 ring-1 ring-rose-600/10">
              <IconBrandInstagram size={14} />
              {t('hero.eyebrow')}
            </span>

            <h1 className="mt-4 text-3xl font-black leading-[1.25] text-slate-900 sm:text-4xl">
              {t('hero.heading')}
            </h1>

            <p className="mt-3 max-w-2xl text-[13px] leading-7 text-slate-500 sm:text-[15px]">
              {t('hero.body')}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href={`mailto:${brand.contact.email}`}
                className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 font-medium text-white shadow-lg shadow-primary/20 transition-colors hover:bg-primary/90 lg:px-8 lg:py-3"
              >
                {t('hero.primaryCta')}
              </a>
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-medium text-slate-700 transition-colors hover:bg-slate-50 lg:px-8 lg:py-3"
              >
                {t('hero.secondaryCta')}
              </Link>
            </div>
          </div>

          <ul className="mt-8 grid gap-2 border-t border-slate-100 pt-5 sm:grid-cols-3">
            {badgeKeys.map((key) => (
              <li
                key={key}
                className="flex items-center gap-2 text-[11.5px] text-slate-600"
              >
                <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <IconCheck size={13} />
                </span>
                {t(`hero.badges.${key}`)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Problem() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="bg-white py-14 sm:py-20">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <div className="max-w-2xl">
          <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
            {t('problem.heading')}
          </h2>
          <p className="mt-3 text-[13px] leading-relaxed text-slate-500 sm:text-[15px]">
            {t('problem.body')}
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {problemKeys.map((key) => (
            <div
              key={key}
              className="rounded-3xl border border-slate-200/70 bg-slate-50/60 p-6"
            >
              <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
                <IconAlertTriangle className="size-5" stroke={1.6} />
              </span>
              <h3 className="mt-4 text-[14px] font-bold text-slate-900">
                {t(`problem.items.${key}.title`)}
              </h3>
              <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                {t(`problem.items.${key}.body`)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="bg-slate-50 py-14 sm:py-20">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <div className="max-w-2xl">
          <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
            {t('features.heading')}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500 sm:text-[15px]">
            {t('features.body')}
          </p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {featureKeys.map((key) => {
            const isPlanned = key === 'agent';

            return (
              <article
                key={key}
                className="flex flex-col rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_18px_45px_-35px_rgba(15,23,42,0.5)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    {featureIcons[key]}
                  </span>
                  <span
                    className={
                      isPlanned
                        ? 'rounded-full bg-amber-50 px-2.5 py-1 text-[10.5px] font-semibold text-amber-700 ring-1 ring-amber-600/10'
                        : 'rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-emerald-600/10'
                    }
                  >
                    {t(`features.items.${key}.status`)}
                  </span>
                </div>
                <h3 className="mt-4 text-[15px] font-bold text-slate-900">
                  {t(`features.items.${key}.title`)}
                </h3>
                <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                  {t(`features.items.${key}.body`)}
                </p>
                <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                  {featurePointKeys.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-[11.5px] text-slate-600"
                    >
                      <IconCheck
                        size={14}
                        className="mt-0.5 shrink-0 text-emerald-500"
                      />
                      {t(`features.items.${key}.points.${point}`)}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="bg-white py-14 sm:py-20">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 md:px-8">
        <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
          {t('steps.heading')}
        </h2>

        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {stepKeys.map((key, index) => (
            <li key={key} className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-indigo-500 text-[13px] font-bold text-white">
                {t('steps.number', { number: index + 1 })}
              </span>
              <div>
                <h3 className="text-[14px] font-bold text-slate-900">
                  {t(`steps.items.${key}.title`)}
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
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
    <section className="relative overflow-hidden bg-slate-950 py-14 sm:py-20">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgba(16,185,129,0.16),transparent_55%)]"
      />
      <div className="container relative mx-auto max-w-5xl px-4 sm:px-6 md:px-8">
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="flex items-start gap-2.5 text-xl font-black text-white sm:text-3xl">
              <IconShieldCheck
                className="mt-1 size-7 shrink-0 text-emerald-400"
                stroke={1.6}
              />
              {t('safety.heading')}
            </h2>
            <p className="mt-4 text-[13px] leading-relaxed text-white/65">
              {t('safety.body')}
            </p>
          </div>

          <ul className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.05] p-6 backdrop-blur-xl">
            {safetyPointKeys.map((key) => (
              <li
                key={key}
                className="flex items-start gap-2.5 text-[12.5px] text-white/80"
              >
                <IconCheck
                  size={15}
                  className="mt-0.5 shrink-0 text-emerald-400"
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

function FinalCta() {
  const t = useTranslations('agencyLanding');

  return (
    <section className="bg-slate-50 py-14 sm:py-20">
      <div className="container mx-auto max-w-4xl px-4 text-center sm:px-6 md:px-8">
        <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
          {t('cta.heading')}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-[13px] leading-relaxed text-slate-500">
          {t('cta.body')}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <a
            href={`mailto:${brand.contact.email}`}
            className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 font-medium text-white shadow-lg shadow-primary/25 transition-colors hover:bg-primary/90 lg:px-8 lg:py-3"
          >
            {t('cta.primaryCta')}
          </a>
          <Link
            href="/login"
            className="group inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-600 transition hover:text-primary"
          >
            {t('cta.secondaryCta')}
            <IconArrowLeft
              size={15}
              className="transition-transform group-hover:-translate-x-0.5 ltr:rotate-180 ltr:group-hover:translate-x-0.5"
            />
          </Link>
        </div>

        <p className="mt-5 text-[11px] text-slate-400">{t('cta.footnote')}</p>
      </div>
    </section>
  );
}
