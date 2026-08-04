import { RootLayout } from '@/components/layout/layout.component.root';
import Link from 'next/link';

/**
 * Shared revision date for all three documents — they describe one service and
 * are reviewed together, so they must never show different dates. Bump this
 * whenever any of them changes substantively.
 */
export const LEGAL_UPDATED_AT = '۱۳ مرداد ۱۴۰۵';

/**
 * Shared shell for the legal documents (E7-5): privacy policy, terms and data
 * deletion. These are hard Meta App Review prerequisites, so they live at
 * stable top-level URLs (`/privacy`, `/terms`, `/data-deletion`) that go into
 * the Meta app settings and must not move.
 */
export function LegalDocument({
  title,
  intro,
  updatedAt,
  children,
}: {
  title: string;
  intro: string;
  /** Shown to the reader — a legal document without a date is not usable. */
  updatedAt: string;
  children: React.ReactNode;
}) {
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
            آخرین به‌روزرسانی: {updatedAt}
          </p>
        </header>

        <div className="mt-8 space-y-8">{children}</div>

        <nav className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 pt-6 text-[12px]">
          <Link href="/privacy" className="text-slate-500 hover:text-primary">
            سیاست حریم خصوصی
          </Link>
          <Link href="/terms" className="text-slate-500 hover:text-primary">
            شرایط استفاده
          </Link>
          <Link
            href="/data-deletion"
            className="text-slate-500 hover:text-primary"
          >
            حذف اطلاعات
          </Link>
        </nav>
      </article>
    </RootLayout>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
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
