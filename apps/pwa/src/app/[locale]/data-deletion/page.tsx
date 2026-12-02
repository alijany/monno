import { brand } from '@/config/brand.config';
import { defaultLocale, servedLocales } from '@/i18n/i18n.config';
import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { DataDeletionContentEn } from './data-deletion.content.en';
import { DataDeletionContentFa } from './data-deletion.content.fa';

/**
 * Data deletion instructions (E7-5).
 *
 * Meta accepts **either** a "Data Deletion Instructions URL" (this page) or a
 * signed-request deletion callback endpoint. The instructions URL is what we
 * submit: the callback would have to delete conversation/message records that
 * don't exist yet (E2-M1), so implementing it now would be a stub that lies.
 * Revisit when the conversation store lands — see docs/engine/e7-public-site.md.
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
        description: `How to request deletion of your information from ${brand.name} and revoke Instagram access.`,
        alternates: localeAlternates,
      }
    : {
        title: `حذف اطلاعات | ${brand.nameFa}`,
        description:
          'چطور حذف اطلاعات خود را از مونو درخواست کنید و دسترسی اینستاگرام را قطع کنید.',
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
