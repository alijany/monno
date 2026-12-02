import { brand } from '@/config/brand.config';
import { defaultLocale, servedLocales } from '@/i18n/i18n.config';
import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { PrivacyContentEn } from './privacy.content.en';
import { PrivacyContentFa } from './privacy.content.fa';

/**
 * Privacy policy (E7-5) — a hard Meta App Review prerequisite; its URL goes
 * into the Meta app settings and must stay stable.
 *
 * It describes the implemented data flow (see
 * docs/engine/e2-engagement-agent.md §4). Keep both language versions in sync
 * when data flows change, especially Instagram processing and sub-processors.
 *
 * `getLocale()` is safe here without breaking static rendering: it just
 * awaits the per-request config that `i18n.request.ts` already resolved from
 * `next/root-params`, so it never touches a request-scoped header. See
 * docs/engine/e8-localization.md.
 */

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();

  // Registered in the Meta app settings and listed in `sitemap.ts`, so each
  // locale URL has to canonicalize to itself. Without this the page inherits
  // the root layout's homepage canonical and tells crawlers it is a duplicate
  // of `/` — which would contradict its own sitemap entry.
  const localeAlternates = {
    canonical: locale === defaultLocale ? '/privacy' : `/${locale}/privacy`,
    languages: Object.fromEntries(
      servedLocales.map((current) => [
        current,
        current === defaultLocale ? '/privacy' : `/${current}/privacy`,
      ]),
    ),
  };

  return locale === 'en'
    ? {
        title: `Privacy Policy | ${brand.name}`,
        description:
          'What information we collect, why, who we share it with, and how you can have it deleted.',
        alternates: localeAlternates,
      }
    : {
        title: `سیاست حریم خصوصی | ${brand.nameFa}`,
        description:
          'چه اطلاعاتی جمع‌آوری می‌کنیم، چرا، با چه کسانی به اشتراک می‌گذاریم و چطور آن را حذف می‌کنید.',
        alternates: localeAlternates,
      };
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  return locale === 'en' ? <PrivacyContentEn /> : <PrivacyContentFa />;
}
