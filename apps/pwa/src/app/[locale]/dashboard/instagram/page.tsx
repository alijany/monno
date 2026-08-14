import { redirect } from '@/i18n/i18n.navigation';
import { routing } from '@/i18n/i18n.routing';
import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';

/**
 * Moved under `/dashboard/agency` (E4-11). Kept as a redirect rather than
 * deleted: this URL is what the Instagram OAuth callback used to return to, so
 * a grant already in flight when this shipped — and any bookmark — still lands
 * somewhere real. `?result=` is forwarded so the outcome is still reported.
 */
export default async function LegacyInstagramPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ result?: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const { result } = await searchParams;

  redirect({
    href: result
      ? { pathname: '/dashboard/agency/instagram', query: { result } }
      : '/dashboard/agency/instagram',
    locale,
  });
}
