'use client';

import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { useMyAgency } from './agency.api';
import { AgencyForm } from './agency.component.form';

/** Identity tab. The shell and the tab strip live in `layout.tsx`. */
export default function AgencyPage() {
  const t = useTranslations('dashboard.agencyForm');
  const { data, error, isLoading, refresh } = useMyAgency();

  return (
    <DataView
      data={data}
      error={error}
      isLoading={isLoading}
      onRetry={refresh}
      errorMessage={t('loadError')}
    >
      <AgencyForm agency={data?.agency ?? null} onSaved={refresh} />
    </DataView>
  );
}
