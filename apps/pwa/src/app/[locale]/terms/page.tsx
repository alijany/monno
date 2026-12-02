import { brand } from '@/config/brand.config';
import { defaultLocale, servedLocales } from '@/i18n/i18n.config';
import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { TermsContentEn } from './terms.content.en';
import { TermsContentFa } from './terms.content.fa';

/**
 * Terms of use (E7-5) — Meta App Review prerequisite; stable URL.
 *
 * Keep both language versions aligned, especially §3 (we are not a party to
 * the sale) and §5 (agency obligations around Instagram platform rules).
 *
 * `getLocale()` is safe here without breaking static rendering — see the note
 * in `privacy/page.tsx`.
 */

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();

  // Registered in the Meta app settings and listed in `sitemap.ts`, so each
  // locale URL has to canonicalize to itself. Without this the page inherits
  // the root layout's homepage canonical and tells crawlers it is a duplicate
  // of `/` — which would contradict its own sitemap entry.
  const localeAlternates = {
    canonical: locale === defaultLocale ? '/terms' : `/${locale}/terms`,
    languages: Object.fromEntries(
      servedLocales.map((current) => [
        current,
        current === defaultLocale ? '/terms' : `/${current}/terms`,
      ]),
    ),
  };

  return locale === 'en'
    ? {
        title: `Terms of Use | ${brand.name}`,
        description:
          'Terms of use for the tour listing service and the agency Instagram tools.',
        alternates: localeAlternates,
      }
    : {
        title: `شرایط استفاده | ${brand.nameFa}`,
        description:
          'شرایط استفاده از سرویس نمایش تورها و ابزارهای اینستاگرام آژانس‌ها.',
        alternates: localeAlternates,
      };
}

export default async function TermsPage() {
  const locale = await getLocale();
  return locale === 'en' ? <TermsContentEn /> : <TermsContentFa />;
}
