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
 * The application form, its sign-in step and the API's refusal reasons. Only
 * the form's slice of `partner` is sent: the rest is panel copy.
 */
export default async function PartnerApplyLayout({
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
        'partner.form',
        'partner.channelTypes',
        'partnerLanding.applyForm',
      ])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
