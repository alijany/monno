'use client';

import { RootLayout } from '@/components/layout/layout.component.root';
import { Link } from '@/i18n/i18n.navigation';
import { ApiError } from '@/libs/api/api.types.error';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconMapOff } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { usePublicTour } from '../tours.api';
import { TourDetail } from '../tours.component.detail';

export default function PublicTourDetailPage() {
  const t = useTranslations('tours.detail');
  const tCommon = useTranslations('common');
  const params = useParams<{ id: string }>();
  const { data, error, isLoading, refresh } = usePublicTour(params?.id);

  // The endpoint 404s departed, removed and non-listed tours — a stale link
  // deserves an explanation and a way back, not a generic failure.
  if ((error as ApiError)?.status === 404) {
    return (
      <RootLayout>
        <div className="container mx-auto max-w-2xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-col items-center rounded-2xl border border-line bg-white p-8 text-center sm:p-10">
            <span className="flex size-12 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
              <IconMapOff className="size-6" stroke={1.5} />
            </span>
            <h1 className="mt-4 text-lg font-bold text-brand-ink">
              {t('unavailableTitle')}
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
              {t('unavailableDescription')}
            </p>
            <Link href="/" className="mt-6">
              <Button variant="primary" size="lg">
                {t('viewActiveTours')}
              </Button>
            </Link>
          </div>
        </div>
      </RootLayout>
    );
  }

  return (
    <RootLayout>
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
        retryText={tCommon('retry')}
        errorTitle={t('loadErrorTitle')}
        errorMessage={t('loadErrorMessage')}
        variant="inline"
        className="container mx-auto min-h-[50vh] max-w-6xl px-4 py-12 sm:px-6 md:px-8"
      >
        {data && <TourDetail tour={data} />}
      </DataView>
    </RootLayout>
  );
}
