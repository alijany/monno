import { brand } from '@/config/brand.config';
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
 * ⚠️ Not legally reviewed. The response window promised (۳۰ روز / 30 days) is
 * a commitment — keep it aligned with what operations can actually deliver.
 *
 * Persian is the reviewed source; English (`data-deletion.content.en.tsx`) is
 * an AI-assisted translation pending its own professional review.
 *
 * `getLocale()` is safe here without breaking static rendering — see the note
 * in `privacy/page.tsx`.
 */

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();

  return locale === 'en'
    ? {
        title: `Data Deletion | ${brand.name}`,
        description: `How to request deletion of your information from ${brand.name} and revoke Instagram access.`,
      }
    : {
        title: `حذف اطلاعات | ${brand.name}`,
        description:
          'چطور حذف اطلاعات خود را از Veravoy درخواست کنید و دسترسی اینستاگرام را قطع کنید.',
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
