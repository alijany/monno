'use client';

import { RootLayout } from '@/components/layout/layout.component.root';
import { ApiError } from '@/libs/api/api.types.error';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconMapOff } from '@tabler/icons-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { usePublicTour } from '../tours.api';
import { TourDetail } from '../tours.component.detail';

export default function PublicTourDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, error, isLoading, refresh } = usePublicTour(params?.id);

  // The endpoint 404s departed, removed and non-listed tours — a stale link
  // deserves an explanation and a way back, not a generic failure.
  if ((error as ApiError)?.status === 404) {
    return (
      <RootLayout>
        <div className="container mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
          <IconMapOff className="size-10 text-slate-300" stroke={1.5} />
          <h1 className="mt-4 text-lg font-bold text-slate-800">
            این تور دیگر در دسترس نیست
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
            ممکن است تاریخ حرکت گذشته باشد یا آژانس آن را برداشته باشد. تورهای
            فعال دیگر را ببینید.
          </p>
          <Link href="/tours" className="mt-6">
            <Button variant="primary" size="lg" className="text-white">
              مشاهده تورهای فعال
            </Button>
          </Link>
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
        errorTitle="تور بارگذاری نشد"
        errorMessage="ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید."
        className="py-6"
      >
        {data && <TourDetail tour={data} />}
      </DataView>
    </RootLayout>
  );
}
