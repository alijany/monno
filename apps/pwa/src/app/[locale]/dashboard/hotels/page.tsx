'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { CitySelect } from '@/components/locations/locations.component.city-select';
import { LocationCity } from '@/libs/locations/locations.types';
import { Button } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAdminHotels } from './hotels.api';
import { HotelFormModal } from './hotels.component.form-modal';
import { HotelList } from './hotels.component.list';
import { AdminHotelFilters, HOTEL_STATUSES, HotelStatus } from './hotels.types';

const PAGE_SIZE = 20;

export default function HotelsPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.hotels.roles}>
      <DashboardLayout>
        <HotelsScreen />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

function HotelsScreen() {
  const t = useTranslations('dashboard.hotels');
  const [editing, setEditing] = useState<number | 'new'>();
  const [filters, setFilters] = useState<AdminHotelFilters>({});
  const [search, setSearch] = useState('');
  const [city, setCity] = useState<LocationCity | null>(null);
  const { data, error, isLoading, refresh } = useAdminHotels({ ...filters, limit: PAGE_SIZE });

  const setFilter = (next: AdminHotelFilters) => setFilters({ ...filters, ...next, page: 0 });
  const hasFilters = !!(filters.q || filters.cityId || filters.status);

  return (
    <div className="flex grow flex-col gap-4 overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div className="min-w-0 grow">
          <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">{t('intro')}</p>
        </div>
        <Button size="sm" className="min-h-11 gap-1.5" onClick={() => setEditing('new')}>
          <IconPlus className="size-4" />
          {t('add')}
        </Button>
      </header>

      <div className="flex grow flex-col gap-4 overflow-auto rounded-2xl border border-line bg-white p-4 lg:p-5">
        <form
          aria-label={t('filters.title')}
          className="grid gap-3 lg:grid-cols-[minmax(14rem,1fr)_minmax(12rem,18rem)_minmax(10rem,14rem)_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            setFilter({ q: search.trim() || undefined });
          }}
        >
          <div className="flex overflow-hidden rounded-xl border border-line focus-within:ring-1 focus-within:ring-primary">
            <label htmlFor="hotel-search" className="sr-only">
              {t('filters.search')}
            </label>
            <input
              id="hotel-search"
              type="search"
              maxLength={120}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('filters.searchPlaceholder')}
              className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none"
            />
            <button
              type="submit"
              className="min-w-11 px-3 text-slate-500 hover:bg-slate-50"
              aria-label={t('filters.searchAction')}
            >
              <IconSearch className="size-5" />
            </button>
          </div>

          <div>
            <label htmlFor="hotel-city-filter" className="sr-only">
              {t('filters.city')}
            </label>
            <CitySelect
              inputId="hotel-city-filter"
              value={city}
              onChange={(next) => {
                setCity(next);
                setFilter({ cityId: next?.id });
              }}
              placeholder={t('filters.cityPlaceholder')}
            />
          </div>

          <div>
            <label htmlFor="hotel-status-filter" className="sr-only">
              {t('filters.status')}
            </label>
            <select
              id="hotel-status-filter"
              className="min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              value={filters.status ?? ''}
              onChange={(event) =>
                setFilter({ status: (event.target.value || undefined) as HotelStatus | undefined })
              }
            >
              <option value="">{t('filters.anyStatus')}</option>
              {HOTEL_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`filters.statuses.${status}`)}
                </option>
              ))}
            </select>
          </div>

          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11"
              onClick={() => {
                setSearch('');
                setCity(null);
                setFilters({});
              }}
            >
              {t('filters.clear')}
            </Button>
          )}
        </form>

        <div>
          {data && (
            <p className="mb-3 text-sm text-slate-500">
              {t('results', { count: data.meta.total })}
            </p>
          )}
          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            isEmpty={(loaded) => !loaded?.items.length}
            emptyMessage={t(hasFilters ? 'filteredEmpty' : 'empty')}
            errorTitle={t('dataError.title')}
            errorMessage={t('dataError.message')}
            retryText={t('dataError.retry')}
            onRetry={refresh}
          >
            {data && (
              <>
                <HotelList hotels={data.items} onEdit={(hotel) => setEditing(hotel.id)} />
                <div className="pt-6">
                  <Pagination
                    itemPerPage={PAGE_SIZE}
                    page={(filters.page ?? 0) + 1}
                    totalCount={data.meta.total}
                    onNavigate={(page) => {
                      setFilters({ ...filters, page: page - 1 });
                      return '#';
                    }}
                  />
                </div>
              </>
            )}
          </DataView>
        </div>
      </div>

      <HotelFormModal
        hotelId={editing}
        onClose={() => setEditing(undefined)}
        onSaved={refresh}
      />
    </div>
  );
}
