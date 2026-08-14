'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconInbox, IconRefresh } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAgencyInquiries } from './inquiries.api';
import { InquiryList } from './inquiries.component.list';
import {
  AgencyInquiryFilter,
  inquiryFilters,
} from './inquiries.types';

export default function AgencyInquiriesPage() {
  const t = useTranslations('dashboard.inquiries');
  const [filter, setFilter] = useState<AgencyInquiryFilter>('new');
  const { data, error, isLoading, refresh } = useAgencyInquiries(filter);

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.inquiries.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col gap-3 overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-4">
            <div>
              <h1 className="font-bold text-slate-900">{t('title')}</h1>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
                {t('intro')}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={refresh}
              className="gap-1.5"
            >
              <IconRefresh className="size-4" stroke={1.8} aria-hidden />
              {t('refresh')}
            </Button>
          </header>

          <div
            className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2"
            aria-label={t('title')}
          >
            {inquiryFilters.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFilter(item)}
                aria-pressed={filter === item}
                className={cn(
                  'rounded-xl px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                  filter === item
                    ? 'bg-primary text-primary-ink'
                    : 'text-slate-500 hover:bg-slate-50',
                )}
              >
                {t(`filters.${item}`)}
              </button>
            ))}
          </div>

          <div className="grow overflow-auto rounded-2xl bg-white p-4">
            <DataView
              data={data}
              error={error}
              isLoading={isLoading}
              isEmpty={(loaded) => !loaded.items.length}
              emptyMessage={t(`empty.${filter}`)}
              emptyIcon={<IconInbox className="size-7" stroke={1.6} />}
              errorMessage={t('loadError')}
              retryText={t('retry')}
              onRetry={refresh}
              variant="inline"
            >
              {data?.items && (
                <InquiryList inquiries={data.items} onChanged={refresh} />
              )}
            </DataView>
          </div>
        </div>
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
