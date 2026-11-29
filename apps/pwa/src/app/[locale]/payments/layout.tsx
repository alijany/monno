import { locales, ROOT_CLIENT_NAMESPACES } from '@/i18n/i18n.config';
import { routing } from '@/i18n/i18n.routing';
import pick from 'lodash/pick';
import type { Metadata } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';

/** Payment status pages are private to the payer: never indexed. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

/** Ships the `payments` namespace to this subtree only, as the dashboard layout does. */
export default async function PaymentsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const messages = await getMessages({ locale });
  return (
    <NextIntlClientProvider
      messages={pick(messages, [...ROOT_CLIENT_NAMESPACES, 'payments'])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
