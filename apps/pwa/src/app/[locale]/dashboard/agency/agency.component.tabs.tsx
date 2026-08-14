'use client';

import { Link, usePathname } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconBrandInstagram,
  IconBuildingStore,
  IconWorldWww,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';

/**
 * The agency's three setup surfaces as one destination (E4-11).
 *
 * Identity, the Instagram connection and the website channel used to be three
 * sidebar entries, sitting at the same level as the screens an agency works in
 * every day — and with the website one separated from its two siblings by
 * «تورهای من» and «تقویم انتشار». They answer one question between them: who is
 * my agency, and what is it connected to.
 *
 * **Nested routes, not tab state.** The Instagram OAuth callback comes back to a
 * URL and has to be able to land on its own tab, and the home checklist links
 * straight to a step. Each tab also keeps its own form and its own endpoint, so
 * §2.4's rule survives untouched: the danger was ever *one* form whose save
 * carried both an identity edit and a change of crawl consent, and three routes
 * with three submits cannot do that.
 */
const TABS = [
  {
    href: '/dashboard/agency',
    labelKey: 'profile',
    icon: IconBuildingStore,
  },
  {
    href: '/dashboard/agency/instagram',
    labelKey: 'instagram',
    icon: IconBrandInstagram,
  },
  {
    href: '/dashboard/agency/website',
    labelKey: 'website',
    icon: IconWorldWww,
  },
] as const;

export function AgencyTabs() {
  const pathname = usePathname();
  const t = useTranslations('dashboard.agencyTabs');

  return (
    <div className="border-b border-slate-200">
      {/* Scrolls rather than wraps: three tabs fit at 390px, but a longer
          translation must never push the page into a horizontal scroll. */}
      <nav
        aria-label={t('aria')}
        className="-mb-px flex gap-1 overflow-x-auto"
      >
        {TABS.map(({ href, labelKey, icon: Icon }) => {
          // Exact match: `/dashboard/agency` is a prefix of the other two, so
          // `startsWith` would light up all three on every child route.
          const isActive = pathname === href;

          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors',
                isActive
                  ? 'border-primary text-primary-700'
                  : 'border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-700',
              )}
            >
              <Icon className="size-4.5 shrink-0" />
              {t(labelKey)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
