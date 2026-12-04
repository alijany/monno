import { RootLayout } from '@/components/layout/layout.component.root';
import { servedLocales, type LocalePageProps } from '@/i18n/i18n.config';
import { getPathname } from '@/i18n/i18n.navigation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { AgencyRegisterFlow } from './agency-register.component.flow';

const publicPath = '/for-agencies/register';

export async function generateMetadata({
  params,
}: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agencyLanding.register.meta' });

  return {
    title: t('title'),
    description: t('description'),
    // A form, not a page to arrive on from search: `/for-agencies` is the one
    // that explains the product and links here.
    robots: { index: false, follow: true },
    alternates: {
      canonical: getPathname({ href: publicPath, locale }),
      languages: Object.fromEntries(
        servedLocales.map((current) => [
          current,
          getPathname({ href: publicPath, locale: current }),
        ]),
      ),
    },
  };
}

/** Agency registration (E4-1), with sign-in as its last step. */
export default async function AgencyRegisterPage({ params }: LocalePageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agencyLanding.register' });

  return (
    <RootLayout>
      <section className="bg-canvas py-8 sm:py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 md:px-8">
          <p className="text-[11px] font-bold text-primary-700">{t('eyebrow')}</p>
          <h1 className="mt-2 text-2xl font-black leading-[1.25] tracking-[-0.03em] text-brand-ink sm:text-[2rem]">
            {t('heading')}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">{t('intro')}</p>

          <div className="mt-6">
            <Suspense fallback={null}>
              <AgencyRegisterFlow />
            </Suspense>
          </div>
        </div>
      </section>
    </RootLayout>
  );
}
