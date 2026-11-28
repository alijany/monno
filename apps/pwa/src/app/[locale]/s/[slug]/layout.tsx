import { ROOT_CLIENT_NAMESPACES } from '@/i18n/i18n.config';
import { routing } from '@/i18n/i18n.routing';
import pick from 'lodash/pick';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';

/**
 * Partner storefront subtree (E10-4). Reached only through a storefront host:
 * `proxy.ts` rewrites `<slug>.<parent>/...` here and answers 404 for `/s/...`
 * on every other host.
 *
 * Ships the `tours` namespace for the reused tour card and detail, and
 * `storefront` for the storefront's own client components. The root
 * namespaces are re-sent because a nested provider replaces the catalog.
 */
export default async function StorefrontLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const messages = await getMessages({ locale });

  return (
    <NextIntlClientProvider
      messages={pick(messages, [
        ...ROOT_CLIENT_NAMESPACES,
        'tours',
        'storefront',
      ])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
