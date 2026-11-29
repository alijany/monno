import { ROOT_CLIENT_NAMESPACES } from '@/i18n/i18n.config';
import { routing } from '@/i18n/i18n.routing';
import pick from 'lodash/pick';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';

/**
 * The editor's canvas draws storefront blocks and tour cards (brief 031), so
 * it needs the `storefront` and `tours` strings besides the dashboard's. A
 * nested provider replaces the inherited catalog, so the dashboard layout's
 * namespaces are sent again.
 */
export default async function StorefrontEditorLayout({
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
        'dashboard',
        'errors',
        'partner',
        'storefront',
        'tours',
      ])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
