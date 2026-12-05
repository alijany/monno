import { locales, ROOT_CLIENT_NAMESPACES } from '@/i18n/i18n.config';
import { routing } from '@/i18n/i18n.routing';
import type { Metadata } from 'next';
import pick from 'lodash/pick';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';

/**
 * Extends the client-side message set with the `dashboard` namespace for this
 * subtree only. The root layout deliberately ships just the shared chrome
 * strings; anything area-specific is added here so it never reaches visitors
 * who only ever see the public pages.
 *
 * The root namespaces have to be re-sent alongside it: a nested provider's
 * `messages` prop replaces the inherited catalog instead of merging with it, so
 * picking only `dashboard` would strip `common`/`calendar`/`format` from every
 * client component under `/dashboard`.
 *
 * Add domain namespaces the same way — either here, or in a layout further
 * down if the strings belong to a single domain.
 */

/**
 * The panel is an application surface, not an acquisition page — one directive
 * here covers every route below it, because metadata merges down and no
 * dashboard page sets `robots` of its own.
 *
 * `noindex` rather than a `robots.txt` disallow: a disallow only stops
 * *crawling*, so a `/dashboard/...` URL picked up from an inbound link can
 * still be indexed — and the crawler is then forbidden from reading the very
 * directive that would have kept it out. `nofollow` comes along because
 * nothing behind the login is a link a crawler should be following, and every
 * page here needs auth anyway.
 *
 * Dropping `canonical` matters as much as the directive: the root layout sets
 * the homepage canonical and the fa/en language map for anything that does not
 * override them, so without this line every panel route would claim to be a
 * duplicate of `/`. `alternates` replaces the parent's whole object, which is
 * what also clears the inherited language alternates.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function DashboardSegmentLayout({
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
      messages={pick(messages, [...ROOT_CLIENT_NAMESPACES, 'dashboard', 'errors', 'partner', 'partnerOffer', 'booking', 'profile', 'tourPrice'])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
