import { locales, ROOT_CLIENT_NAMESPACES } from '@/i18n/i18n.config';
import { routing } from '@/i18n/i18n.routing';
import pick from 'lodash/pick';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

/**
 * Replaces, not extends, the landing layout's catalog: the registration form's
 * fields are worded in the panel's `dashboard.agencyForm`, so only that slice
 * of `dashboard` is sent.
 */
export default async function AgencyRegisterLayout({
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
        'join',
        'login',
        'errors',
        'dashboard.agencyForm',
        'agencyLanding.register',
      ])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
