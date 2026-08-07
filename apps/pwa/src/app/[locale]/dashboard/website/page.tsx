'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { DataView } from '@/ui/molecules';
import { IconShieldLock } from '@tabler/icons-react';
import { useMyAgency } from '../agency/agency.api';
import { WebsiteCard } from './website.component.card';

/**
 * The agency's website channel (E4-8) — the seam between the panel and the tour
 * engine. Its own surface rather than a field on the agency form, because
 * consent must be its own act: bundled into the identity form, every later
 * "fix my phone number" save would re-affirm or withdraw permission to crawl.
 */
export default function WebsitePage() {
  const { data, error, isLoading, refresh } = useMyAgency();

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow space-y-6 overflow-auto">
          <header>
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
              وب‌سایت آژانس
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              اگر تورهای شما روی وب‌سایتتان منتشر می‌شود، می‌توانیم آن‌ها را
              به‌صورت خودکار بخوانیم و در صفحهٔ عمومی ورَوی نشان دهیم.
            </p>
          </header>

          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            onRetry={refresh}
            errorMessage="اطلاعات وب‌سایت بارگذاری نشد."
          >
            <WebsiteCard
              website={data?.agency?.website}
              hasAgency={!!data?.agency}
              onChanged={refresh}
            />
          </DataView>

          <HowItWorksNote />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

/**
 * Sets expectations before they're violated: consent doesn't publish tours, a
 * human has to wire the site up first, and that may take a while.
 */
function HowItWorksNote() {
  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6">
      <h2 className="flex items-center gap-2 font-bold text-slate-900">
        <IconShieldLock className="size-5 text-slate-400" />
        این اطلاعات چطور استفاده می‌شود
      </h2>
      <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
        <li>
          فقط صفحه‌های عمومی سایت شما خوانده می‌شود — همان چیزی که هر بازدیدکنندهٔ
          سایت می‌بیند. هیچ ورود یا دسترسی مدیریتی لازم نیست.
        </li>
        <li>
          خواندن خودکار تورها بلافاصله شروع نمی‌شود؛ ابتدا همکاران ما ساختار سایت
          را بررسی می‌کنند و برای راه‌اندازی با شما هماهنگ می‌شوند.
        </li>
        <li>
          با خاموش‌کردن اجازهٔ خواندن، این کار بلافاصله متوقف می‌شود.
        </li>
        <li>
          تورهای شما تنها پس از تأیید آژانس در صفحهٔ عمومی ورَوی نمایش داده
          می‌شود.
        </li>
      </ul>
    </section>
  );
}
