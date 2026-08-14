import { redirect } from '@/i18n/i18n.navigation';
import { routing } from '@/i18n/i18n.routing';
import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';

/** Moved under `/dashboard/agency` (E4-11) — kept so bookmarks still land. */
export default async function LegacyWebsitePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  redirect({ href: '/dashboard/agency/website', locale });
}
