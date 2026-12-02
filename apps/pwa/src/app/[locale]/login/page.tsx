import LoginPanel from '@/components/auth/auth.component.modal';
import { RootLayout } from '@/components/layout/layout.component.root';
import {
  defaultLocale,
  servedLocales,
  type LocalePageProps,
} from '@/i18n/i18n.config';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

export async function generateMetadata({
  params,
}: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'login.meta' });

  return {
    title: t('title'),
    description: t('description'),
    // The door to the panel, not a page anyone should arrive on from search:
    // it has no content of its own and its only action needs an account. The
    // title and description stay because they are what a member sees in a tab
    // or a shared link — `noindex` governs search, not usefulness.
    robots: { index: false, follow: false },
    alternates: {
      canonical: locale === defaultLocale ? '/login' : `/${locale}/login`,
      languages: Object.fromEntries(
        servedLocales.map((current) => [
          current,
          current === defaultLocale ? '/login' : `/${current}/login`,
        ]),
      ),
    },
  };
}

export default function LoginPage() {
  return (
    <RootLayout>
      <section className="bg-gradient-to-b from-surface-soft to-white px-4 py-6 sm:py-12">
        <div>
          <Suspense fallback={<LoginPanelFallback />}>
            <LoginPanel />
          </Suspense>
        </div>
      </section>
    </RootLayout>
  );
}

function LoginPanelFallback() {
  return (
    <div
      className="mx-auto min-h-[36rem] w-full max-w-[28rem] animate-pulse rounded-3xl border border-line bg-white shadow-lift motion-reduce:animate-none"
      aria-hidden
    />
  );
}
