'use client';

import { Link, usePathname } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { useFormatter, useTranslations } from 'next-intl';
import { usePendingRequestCount } from './leads.requests.api';

/**
 * Leads and incoming traveler requests are two views of one workspace. A
 * request is not a lead until someone accepts it, so they stay separate lists
 * rather than one mixed one.
 */
export function LeadWorkspaceTabs({ enabled = true }: { enabled?: boolean }) {
  const t = useTranslations('dashboard.leads.tabs');
  const format = useFormatter();
  const pathname = usePathname();
  const pending = usePendingRequestCount(enabled);
  const onRequests = pathname.startsWith('/dashboard/leads/requests');
  const onReport = pathname.startsWith('/dashboard/leads/report');

  const tab = (href: string, active: boolean, label: React.ReactNode) => (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        active
          ? 'border-primary text-primary-700'
          : 'border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-700',
      )}
    >
      {label}
    </Link>
  );

  return (
    <nav
      aria-label={t('label')}
      className="-mb-px flex gap-1 overflow-x-auto border-b border-line"
    >
      {tab('/dashboard/leads', !onRequests && !onReport, t('leads'))}
      {tab(
        '/dashboard/leads/requests',
        onRequests,
        <>
          {t('requests')}
          {!!pending && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-100">
              <span className="sr-only">{t('pendingCount', { count: pending })}</span>
              <span aria-hidden>{format.number(pending)}</span>
            </span>
          )}
        </>,
      )}
      {tab('/dashboard/leads/report', onReport, t('report'))}
    </nav>
  );
}
