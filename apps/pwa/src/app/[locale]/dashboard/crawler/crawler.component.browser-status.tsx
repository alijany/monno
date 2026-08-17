'use client';

import { IconBrowser } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useBrowserStatus } from './crawler.api';
import { EMERALD, RED, SLATE, StatusPill } from './crawler.component.status-pill';

/**
 * Compact health indicator for the Camoufox browser backend. Providers that
 * drive a real browser need it; providers that don't need no browser at all.
 */
export function BrowserStatus() {
  const t = useTranslations('dashboard.crawler.browser');
  const format = useFormatter();
  const { data, isLoading } = useBrowserStatus();

  if (isLoading && !data) {
    return <StatusPill tone={SLATE} label={t('checking')} live />;
  }

  if (!data?.configured) {
    return <StatusPill tone={SLATE} label={t('notConfigured')} />;
  }

  if (!data.available) {
    return <StatusPill tone={RED} label={t('unavailable')} />;
  }

  const tabs = data.activeTabs ?? 0;
  return (
    <span className="inline-flex items-center gap-1.5">
      <IconBrowser className="size-4 text-slate-400" aria-hidden="true" />
      <StatusPill
        tone={EMERALD}
        label={
          tabs
            ? t('readyWithTabs', { count: format.number(tabs) })
            : t('ready')
        }
      />
    </span>
  );
}
