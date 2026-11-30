import { locales, ROOT_CLIENT_NAMESPACES } from '@/i18n/i18n.config';
import { routing } from '@/i18n/i18n.routing';
import pick from 'lodash/pick';
import type { Metadata } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';

/** A traveler's own bookings are private to them: never indexed. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

/** Ships the booking strings to this subtree only, as the payments layout does. */
export default async function OrdersLayout({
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
      messages={pick(messages, [
        ...ROOT_CLIENT_NAMESPACES,
        'booking',
        'partnerOffer',
        'errors',
      ])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
