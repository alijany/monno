import { brand } from '@/config/brand.config';
import { defaultLocale, servedLocales } from '@/i18n/i18n.config';
import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { DataDeletionContentEn } from './data-deletion.content.en';
import { DataDeletionContentFa } from './data-deletion.content.fa';

/**
 * Data deletion instructions (E7-5).
 *
 * This stable URL documents verified requests handled by Monno support.
 * It also serves as the Meta data deletion instructions URL.
 *
 * The response window promised in both languages is an operational commitment;
 * keep both versions aligned if it changes.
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
    canonical: locale === defaultLocale ? '/data-deletion' : `/${locale}/data-deletion`,
    languages: Object.fromEntries(
      servedLocales.map((current) => [
        current,
        current === defaultLocale ? '/data-deletion' : `/${current}/data-deletion`,
      ]),
    ),
  };

  return locale === 'en'
    ? {
        title: `Data Deletion | ${brand.name}`,
        description: `How to request deletion of account, booking, or other personal information from ${brand.name}.`,
        alternates: localeAlternates,
      }
    : {
        title: `حذف اطلاعات | ${brand.nameFa}`,
        description:
          'چطور حذف اطلاعات حساب، سوابق رزرو یا سایر اطلاعات شخصی خود را از مونو درخواست کنید.',
        alternates: localeAlternates,
      };
}

export default async function DataDeletionPage() {
  const locale = await getLocale();
  return locale === 'en' ? (
    <DataDeletionContentEn />
  ) : (
    <DataDeletionContentFa />
  );
}
