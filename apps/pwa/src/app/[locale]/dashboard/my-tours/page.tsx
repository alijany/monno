'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Link } from '@/i18n/i18n.navigation';
import { formatAmount } from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconPlaneDeparture, IconPlus, IconWorldWww } from '@tabler/icons-react';
import { useState } from 'react';
import { useMyTours } from './my-tours.api';
import {
  MyTourCard,
  PendingAgencyNotice,
} from './my-tours.component.card';
import { MyTourFormModal } from './my-tours.component.form-modal';
import { MyTour } from './my-tours.types';

const PAGE_SIZE = 30;

/**
 * Filter chips, in the order the agency's questions arrive. One chip row over
 * two query fields: they are alternatives to each other in practice, and two
 * rows of controls on a phone costs more than the combination is worth.
 */
interface TourFilterOption {
  id: string;
  label: string;
  field?: 'capacityStatus' | 'source';
}

const filters: TourFilterOption[] = [
  { id: '', label: 'همه' },
  { id: 'available', label: 'ظرفیت موجود', field: 'capacityStatus' },
  { id: 'filled', label: 'تکمیل‌شده', field: 'capacityStatus' },
  { id: 'manual', label: 'ثبت دستی', field: 'source' },
  { id: 'website', label: 'از وب‌سایت', field: 'source' },
];

/**
 * "تورهای من" (E4-4) — everything the platform holds under this agency, whether
 * the crawler read it from their site or they typed it in here.
 *
 * One list, not two: to an agency a tour is a tour, and the source is a
 * property of the row rather than a reason to split the screen. What differs is
 * only who owns the row's **content** — the card reads that from
 * `canEditContent`. Capacity, at tour and option level, is theirs either way.
 */
export default function MyToursPage() {
  const [filter, setFilter] = useState<string>('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MyTour | undefined>();

  const active = filters.find((option) => option.id === filter);
  const { data, error, isLoading, refresh } = useMyTours({
    capacityStatus: active?.field === 'capacityStatus' ? filter : undefined,
    source: active?.field === 'source' ? filter : undefined,
    limit,
  });

  const hasAgency = data ? data.agencyStatus !== null : true;
  const shown = data?.items.length ?? 0;

  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };

  const openEdit = (tour: MyTour) => {
    setEditing(tour);
    setFormOpen(true);
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grow space-y-4 overflow-auto pb-2">
          <header className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">تورهای من</h1>
                <p className="mt-1 text-sm text-slate-600">
                  تورهایی که از وب‌سایت شما خوانده‌ایم، به‌همراه تورهایی که
                  خودتان ثبت می‌کنید.
                </p>
              </div>

              {hasAgency && (
                <Button onClick={openCreate} className="gap-1.5">
                  <IconPlus className="size-4" />
                  ثبت تور
                </Button>
              )}
            </div>

            {hasAgency && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                {filters.map((option) => (
                  <button
                    key={option.id || 'all'}
                    type="button"
                    onClick={() => {
                      setFilter(option.id);
                      setLimit(PAGE_SIZE);
                    }}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                      filter === option.id
                        ? 'border-slate-800 bg-slate-800 text-white'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300',
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </header>

          {/* One fact about the whole account, said once — the cards stay about
              the tours (`tour.visibility.ts`). */}
          {data?.agencyStatus && data.agencyStatus !== 'active' && (
            <PendingAgencyNotice status={data.agencyStatus} />
          )}

          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            onRetry={refresh}
            errorMessage="بارگذاری تورها انجام نشد."
            className="space-y-3"
          >
            {/* Empty is rendered here rather than through DataView's empty
                branch: it is a first-visit screen with two doors, not a "no
                results" notice — the same choice `/dashboard/website` makes. */}
            {shown === 0 && (
              <EmptyState hasAgency={hasAgency} onAdd={openCreate} />
            )}

            {data?.items.map((tour) => (
              <MyTourCard
                key={tour.id}
                tour={tour}
                onChanged={refresh}
                onEdit={openEdit}
              />
            ))}

            {data && shown < data.total && (
              <div className="pt-1 text-center">
                <Button
                  variant="outline"
                  onClick={() => setLimit((current) => current + PAGE_SIZE)}
                  className="border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  نمایش بیشتر ({formatAmount(shown)} از {formatAmount(data.total)})
                </Button>
              </div>
            )}
          </DataView>
        </div>

        <MyTourFormModal
          isOpen={formOpen}
          tour={editing}
          onClose={() => setFormOpen(false)}
          onSaved={refresh}
        />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

/**
 * Empty is the common first visit, so it offers both doors rather than only
 * announcing emptiness: type a tour in, or hand us the site we can read them
 * from. Which one is right depends on whether the agency has a website — a
 * question this screen deliberately doesn't try to answer for them.
 */
function EmptyState({
  hasAgency,
  onAdd,
}: {
  hasAgency: boolean;
  onAdd: () => void;
}) {
  if (!hasAgency) {
    return (
      <div className="rounded-3xl border border-slate-200/70 bg-white px-5 py-8 text-center shadow-sm">
        <IconPlaneDeparture className="mx-auto size-10 text-slate-300" />
        <p className="mt-3 text-sm text-slate-600">
          برای ثبت تور، ابتدا مشخصات آژانس خود را کامل کنید.
        </p>
        <Link href="/dashboard/agency" className="mt-4 inline-block">
          <Button size="sm">ثبت مشخصات آژانس</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-slate-200/70 bg-white px-5 py-8 text-center shadow-sm">
      <IconPlaneDeparture className="mx-auto size-10 text-slate-300" />
      <p className="mt-3 text-sm text-slate-600">
        هنوز توری اینجا نیست. تورهایتان را دستی ثبت کنید، یا اگر روی وب‌سایت
        شما منتشر می‌شوند، سایت را معرفی کنید تا از همان‌جا بخوانیمشان.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button size="sm" onClick={onAdd} className="gap-1.5">
          <IconPlus className="size-4" />
          ثبت تور
        </Button>
        <Link href="/dashboard/agency/website">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <IconWorldWww className="size-4" />
            معرفی وب‌سایت
          </Button>
        </Link>
      </div>
    </div>
  );
}
