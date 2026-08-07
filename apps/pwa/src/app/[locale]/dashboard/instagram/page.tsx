'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { DataView } from '@/ui/molecules';
import { IconShieldLock } from '@tabler/icons-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { useMyAgency } from '../agency/agency.api';
import { useInstagramConnection } from './instagram.api';
import { InstagramConnectionCard } from './instagram.component.connection-card';
import { ConnectResult, connectResultMessages } from './instagram.types';

export default function InstagramPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        {/* useSearchParams needs a Suspense boundary in the App Router. */}
        <Suspense fallback={null}>
          <InstagramContent />
        </Suspense>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function InstagramContent() {
  const connection = useInstagramConnection();
  const agency = useMyAgency();

  useConnectResultToast(connection.refresh);

  return (
    <div className="grow space-y-6 overflow-auto">
      <header>
        <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
          حساب اینستاگرام
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          اتصال آژانس شما به اینستاگرام؛ انتشار پست و پاسخ‌گویی از همین‌جا انجام
          می‌شود.
        </p>
      </header>

      <DataView
        data={connection.data}
        error={connection.error}
        isLoading={connection.isLoading || agency.isLoading}
        onRetry={connection.refresh}
        errorMessage="وضعیت اتصال اینستاگرام بارگذاری نشد."
      >
        <InstagramConnectionCard
          account={connection.data?.account ?? null}
          hasAgency={!!agency.data?.agency}
          onChanged={connection.refresh}
        />
      </DataView>

      <PermissionsNote />
    </div>
  );
}

/**
 * The OAuth callback lands back here with `?result=`. Toast it once, then strip
 * the parameter so a refresh (or a shared URL) doesn't replay a stale outcome.
 */
function useConnectResultToast(onConnected: () => void) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const handled = useRef(false);

  useEffect(() => {
    const result = searchParams.get('result') as ConnectResult | null;
    if (!result || handled.current) return;

    handled.current = true;
    const message = connectResultMessages[result];

    if (message?.tone === 'success') {
      toast.success(message.text);
      onConnected();
    } else {
      toast.error(message?.text ?? 'اتصال انجام نشد.');
    }

    router.replace('/dashboard/instagram');
  }, [searchParams, router, onConnected]);
}

function PermissionsNote() {
  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6">
      <h2 className="flex items-center gap-2 font-bold text-slate-900">
        <IconShieldLock className="size-5 text-slate-400" />
        امنیت حساب شما
      </h2>
      <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
        <li>
          اتصال از طریق ورود رسمی اینستاگرام انجام می‌شود؛ رمز عبور شما هرگز به
          ورَوی داده نمی‌شود.
        </li>
        <li>
          هیچ پستی بدون تأیید شما منتشر نمی‌شود و هیچ پیامی بدون بازبینی ارسال
          نمی‌شود.
        </li>
        <li>
          با قطع اتصال، دسترسی ورَوی بلافاصله متوقف می‌شود. می‌توانید دسترسی را
          از تنظیمات اینستاگرام هم لغو کنید.
        </li>
      </ul>
    </section>
  );
}
