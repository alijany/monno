'use client';

import { RootLayout } from '@/components/layout/layout.component.root';
import { Button } from '@/ui/atoms';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';

/**
 * The other half of the 404 split: when the public API is unreachable or
 * answers 500, the tour has *not* been removed and must not be reported as
 * missing. This boundary keeps that failure a genuine error — retryable, and
 * never a signal to a crawler that the URL is gone.
 *
 * Replaces the retry affordance `DataView` used to provide on this route now
 * that the data is fetched on the server.
 */
export default function TourDetailError({ reset }: { reset: () => void }) {
  const t = useTranslations('tours.detail');
  const tCommon = useTranslations('common');

  return (
    <RootLayout>
      <div className="container mx-auto max-w-2xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col items-center rounded-2xl border border-line bg-white p-8 text-center sm:p-10">
          <span className="flex size-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <IconAlertTriangle className="size-6" stroke={1.5} />
          </span>
          <h1 className="mt-4 text-lg font-bold text-brand-ink">
            {t('loadErrorTitle')}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
            {t('loadErrorMessage')}
          </p>
          <Button variant="primary" size="lg" className="mt-6" onClick={reset}>
            {tCommon('retry')}
          </Button>
        </div>
      </div>
    </RootLayout>
  );
}
