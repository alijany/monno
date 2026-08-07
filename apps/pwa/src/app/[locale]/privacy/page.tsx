import { brand } from '@/config/brand.config';
import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { PrivacyContentEn } from './privacy.content.en';
import { PrivacyContentFa } from './privacy.content.fa';

/**
 * Privacy policy (E7-5) — a hard Meta App Review prerequisite; its URL goes
 * into the Meta app settings and must stay stable.
 *
 * ⚠️ Drafted to describe what the system actually does (see the data model in
 * docs/engine/e2-engagement-agent.md §4). It is **not** legally reviewed —
 * counsel must check it against the Canadian entity's obligations before the
 * site goes live. Keep it in sync when data flows change: the sections on
 * Instagram messages and on sub-processors are the ones a reviewer reads.
 *
 * Persian is the reviewed source; English (`privacy.content.en.tsx`) is an
 * AI-assisted translation pending its own professional review — see the note
 * at the top of that file.
 *
 * `getLocale()` is safe here without breaking static rendering: it just
 * awaits the per-request config that `i18n.request.ts` already resolved from
 * `next/root-params`, so it never touches a request-scoped header. See
 * docs/engine/e8-localization.md.
 */

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();

  return locale === 'en'
    ? {
        title: `Privacy Policy | ${brand.name}`,
        description:
          'What information we collect, why, who we share it with, and how you can have it deleted.',
      }
    : {
        title: `سیاست حریم خصوصی | ${brand.name}`,
        description:
          'چه اطلاعاتی جمع‌آوری می‌کنیم، چرا، با چه کسانی به اشتراک می‌گذاریم و چطور آن را حذف می‌کنید.',
      };
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  return locale === 'en' ? <PrivacyContentEn /> : <PrivacyContentFa />;
}
