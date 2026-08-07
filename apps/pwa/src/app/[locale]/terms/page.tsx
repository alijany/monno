import { brand } from '@/config/brand.config';
import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { TermsContentEn } from './terms.content.en';
import { TermsContentFa } from './terms.content.fa';

/**
 * Terms of use (E7-5) — Meta App Review prerequisite; stable URL.
 *
 * ⚠️ Not legally reviewed. The clauses that matter most to get right are §3
 * (we are not a party to the sale — Invariant 7, the traditional path stays
 * open) and §5 (agency obligations around Instagram platform rules).
 *
 * Persian is the reviewed source; English (`terms.content.en.tsx`) is an
 * AI-assisted translation pending its own professional review.
 *
 * `getLocale()` is safe here without breaking static rendering — see the note
 * in `privacy/page.tsx`.
 */

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();

  return locale === 'en'
    ? {
        title: `Terms of Use | ${brand.name}`,
        description:
          'Terms of use for the tour listing service and the agency Instagram tools.',
      }
    : {
        title: `شرایط استفاده | ${brand.name}`,
        description:
          'شرایط استفاده از سرویس نمایش تورها و ابزارهای اینستاگرام آژانس‌ها.',
      };
}

export default async function TermsPage() {
  const locale = await getLocale();
  return locale === 'en' ? <TermsContentEn /> : <TermsContentFa />;
}
