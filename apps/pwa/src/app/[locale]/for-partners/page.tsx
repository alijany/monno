import { RootLayout } from '@/components/layout/layout.component.root';
import { servedLocales, type LocalePageProps } from '@/i18n/i18n.config';
import { getPathname, Link } from '@/i18n/i18n.navigation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

const publicPath = '/for-partners';
/** The form for a first application; the panel holds an existing one. */
const applicationPath = '/for-partners/apply';
const panelPath = '/dashboard/partner';
const stepKeys = ['application', 'review', 'commission'] as const;

export async function generateMetadata({
  params,
}: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'partnerLanding.meta' });

  return {
    title: t('title'),
    description: t('description'),
    alternates: {
      canonical: getPathname({ href: publicPath, locale }),
      languages: Object.fromEntries(
        servedLocales.map((locale) => [
          locale,
          getPathname({ href: publicPath, locale }),
        ]),
      ),
    },
  };
}

export default async function ForPartnersPage({ params }: LocalePageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'partnerLanding' });

  return (
    <RootLayout>
      <section className="border-b border-line bg-white py-10 sm:py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <h1 className="max-w-3xl text-[2rem] font-black leading-[1.2] tracking-[-0.035em] text-brand-ink sm:text-[2.5rem]">
            {t('heading')}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-700">
            {t('intro')}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              href={applicationPath}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-ink transition-colors duration-200 hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('apply')}
            </Link>
            <Link
              href={panelPath}
              className="inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-slate-700 underline decoration-slate-400 underline-offset-4 transition-colors duration-200 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('checkStatus')}
            </Link>
          </div>
        </div>
      </section>

      <section className="py-10 sm:py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
          <h2 className="text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]">
            {t('steps.heading')}
          </h2>
          <ol className="mt-5 grid gap-3 md:grid-cols-3 md:gap-4">
            {stepKeys.map((key) => (
              <li key={key} className="rounded-2xl border border-line bg-white p-5">
                <h3 className="text-[15px] font-bold text-slate-900">
                  {t(`steps.${key}.title`)}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">
                  {t(`steps.${key}.body`)}
                </p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {t('rollout')}
          </p>
        </div>
      </section>
    </RootLayout>
  );
}
