'use client';

import { useAuth } from '@/components/auth/auth.context.provider';
import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { useMyAgency } from './agency.api';
import { AgencyForm } from './agency.component.form';

/** Identity tab. The shell and the tab strip live in `layout.tsx`. */
export default function AgencyPage() {
  const t = useTranslations('dashboard.agencyForm');
  const { data, error, isLoading, refresh } = useMyAgency();
  const { refreshProfile } = useAuth();
  const agency = data?.agency ?? null;

  const handleSaved = () => {
    refresh();
    // Creating an agency also creates the membership the menus read.
    if (!agency) refreshProfile();
  };

  return (
    <DataView
      data={data}
      error={error}
      isLoading={isLoading}
      onRetry={refresh}
      errorMessage={t('loadError')}
    >
      <AgencyForm agency={agency} onSaved={handleSaved} />
    </DataView>
  );
}
