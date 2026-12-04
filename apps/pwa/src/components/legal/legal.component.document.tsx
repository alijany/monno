import { RootLayout } from '@/components/layout/layout.component.root';
import { Link } from '@/i18n/i18n.navigation';
import { getFormatter, getTranslations } from 'next-intl/server';

/**
 * Shared revision instant for all three documents — they describe one service
 * and are reviewed together, so they must never show different dates. Bump
 * this whenever any of them changes substantively.
 *
 * A plain `Date` rather than a formatted string: `LegalDocument` below renders
 * it through `getFormatter()`, which resolves the calendar from the locale the
 * same way every other date in the app does — Jalali under `fa`
 * (۱۳ مرداد ۱۴۰۵), Gregorian under `en` (August 4, 2026). One instant, no
 * duplicated date arithmetic between languages.
 */
export const LEGAL_UPDATED_AT = new Date('2026-12-04T00:00:00Z');

/**
 * Shared shell for the legal documents (E7-5): privacy policy, terms and data
 * deletion. These are hard Meta App Review prerequisites, so they live at
 * stable top-level URLs (`/privacy`, `/terms`, `/data-deletion` — unprefixed
 * under the default locale, `/en/...` otherwise) that go into the Meta app
 * settings and must not move.
 *
 * A Server Component throughout (no `'use client'` anywhere in this file), so
 * it reads translations directly via `next-intl/server` rather than through
 * the client message provider — the legal cross-nav strings don't need to be
 * part of the payload shipped to the browser.
 */
export async function LegalDocument({
  title,
  intro,
  updatedAt,
  children,
}: {
  title: string;
  intro: string;
  /** Instant to show as the revision date — always `LEGAL_UPDATED_AT`. */
  updatedAt: Date;
  children: React.ReactNode;
}) {
  const t = await getTranslations('footer');
  const tLegal = await getTranslations('legal');
  const format = await getFormatter();

  return (
    <RootLayout>
      <article className="container mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6 md:px-8">
        <header className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
            {title}
          </h1>
          <p className="mt-3 text-[13px] leading-relaxed text-slate-600">
            {intro}
          </p>
          <p className="mt-4 text-[11px] text-slate-400">
            {tLegal('updatedAt')}: {format.dateTime(updatedAt, 'full')}
          </p>
        </header>

        <div className="mt-8 space-y-8">{children}</div>

        <nav className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 pt-6 text-[12px]">
          <Link href="/privacy" className="text-slate-500 hover:text-primary-700">
            {t('privacy')}
          </Link>
          <Link href="/terms" className="text-slate-500 hover:text-primary-700">
            {t('terms')}
          </Link>
          <Link
            href="/data-deletion"
            className="text-slate-500 hover:text-primary-700"
          >
            {t('dataDeletion')}
          </Link>
        </nav>
      </article>
    </RootLayout>
  );
}

export function LegalSection({
  title,
  id,
  children,
}: {
  title: string;
  /** An anchor other pages link to, such as a form's consent text. */
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3 text-[13px] leading-[2] text-slate-600">
        {children}
      </div>
    </section>
  );
}

/** Bulleted list with the document's spacing — used by every section. */
export function LegalList({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2">
          <span className="mt-[0.9em] size-1 shrink-0 rounded-full bg-slate-300" />
          <span className="flex-1">{item}</span>
        </li>
      ))}
    </ul>
  );
}
