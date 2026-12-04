'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { ReactNode } from 'react';

/** One titled panel on the agency detail page. */
export function DetailPanel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  /** Rendered at the end of the title row — a link, never a decision. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[13px] font-bold text-slate-800">{title}</h2>
          {subtitle && (
            <p className="mt-0.5 text-[11px] leading-5 text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A labelled fact; a missing value says so instead of rendering blank. */
export function Field({
  icon,
  label,
  value,
  dir,
}: {
  icon: ReactNode;
  label: string;
  value?: ReactNode;
  dir?: 'ltr';
}) {
  const t = useTranslations('dashboard.agencies');
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-slate-400">{icon}</span>
      <span className="shrink-0 text-slate-500">{label}:</span>
      {value ? (
        <span dir={dir} className="min-w-0 font-medium text-slate-700">
          {value}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-[12px] text-slate-400">
          <IconAlertTriangle className="size-3.5" />
          {t('detail.notRecorded')}
        </span>
      )}
    </div>
  );
}

export function StateChip({
  on,
  onLabel,
  offLabel,
}: {
  on: boolean;
  onLabel: string;
  offLabel: string;
}) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
        on
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
          : 'bg-amber-50 text-amber-700 ring-amber-100',
      )}
    >
      {on ? onLabel : offLabel}
    </span>
  );
}
