import LoginPanel from '@/components/auth/auth.component.modal';
import { RootLayout } from '@/components/layout/layout.component.root';
import {
  defaultLocale,
  locales,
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
        locales.map((current) => [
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
      <section className="border-b border-line py-8 sm:py-10 lg:py-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 md:px-8">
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
      className="min-h-[34rem] animate-pulse rounded-2xl border border-line bg-white shadow-lift motion-reduce:animate-none"
      aria-hidden
    />
  );
}
