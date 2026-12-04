'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { useCountries, useProvinces } from '@/libs/locations/locations.api';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAdminCities, useLocationImports } from './locations.api';
import { CityFormModal } from './locations.component.city-form-modal';
import { CityList } from './locations.component.city-list';
import { CountriesTab } from './locations.component.countries';
import { ImportPanel } from './locations.component.import-panel';
import { SearchesTab } from './locations.component.searches';
import { AdminCityFilters, isActiveImport } from './locations.types';

const TABS = ['cities', 'countries', 'import', 'searches'] as const;
const PAGE_SIZE = 20;
const SELECT =
  'min-h-11 rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:ring-1 focus:ring-primary disabled:opacity-50';

export default function LocationsPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.locations.roles}>
      <DashboardLayout>
        <LocationsScreen />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}

function LocationsScreen() {
  const t = useTranslations('dashboard.locations');
  const [tab, setTab] = useState<(typeof TABS)[number]>('cities');
  const [editing, setEditing] = useState<number | 'new'>();
  const [filters, setFilters] = useState<AdminCityFilters>({});

  // Read here, not in the import tab, so the list refreshes on completion
  // whichever tab is open.
  const imports = useLocationImports();
  const cities = useAdminCities({ ...filters, limit: PAGE_SIZE });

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
        <div
          role="tablist"
          aria-label={t('tabs.label')}
          className="flex flex-wrap items-center gap-1 border-b border-line"
        >
          {TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                tab === id
                  ? 'border-primary text-primary-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800',
              )}
            >
              {t(`tabs.${id}`)}
              {id === 'import' && isActiveImport(imports.data?.[0]) && (
                <span className="size-1.5 rounded-full bg-sky-500" role="img" aria-label={t('tabs.active')} />
              )}
            </button>
          ))}
        </div>

        {tab === 'searches' ? (
          <SearchesTab />
        ) : tab === 'import' ? (
          <ImportPanel imports={imports} />
        ) : tab === 'countries' ? (
          <CountriesTab onOpenImport={() => setTab('import')} />
        ) : (
          <CitiesTab
            cities={cities}
            filters={filters}
            onFiltersChange={setFilters}
            onEdit={setEditing}
            onOpenImport={() => setTab('import')}
          />
        )}
      </div>

      <CityFormModal
        cityId={editing}
        onClose={() => setEditing(undefined)}
        onSaved={cities.refresh}
      />
    </div>
  );
}

function CitiesTab({
  cities: { data, error, isLoading, refresh },
  filters,
  onFiltersChange,
  onEdit,
  onOpenImport,
}: {
  cities: ReturnType<typeof useAdminCities>;
  filters: AdminCityFilters;
  onFiltersChange: (filters: AdminCityFilters) => void;
  onEdit: (id: number) => void;
  onOpenImport: () => void;
}) {
  const t = useTranslations('dashboard.locations');
  const locale = useLocale();
  const [search, setSearch] = useState(filters.q ?? '');
  const countries = useCountries();
  const provinces = useProvinces(filters.countryId);

  const setFilter = (next: AdminCityFilters) =>
    onFiltersChange({ ...filters, ...next, page: 0 });
  const hasFilters = !!(filters.q || filters.countryId);

  return (
    <>
      <form
        aria-label={t('filters.title')}
        className="grid gap-3 lg:grid-cols-[minmax(14rem,1fr)_minmax(10rem,14rem)_minmax(10rem,14rem)_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          setFilter({ q: search.trim() || undefined });
        }}
      >
        <div className="flex overflow-hidden rounded-xl border border-line focus-within:ring-1 focus-within:ring-primary">
          <label htmlFor="city-search" className="sr-only">
            {t('filters.search')}
          </label>
          <input
            id="city-search"
            type="search"
            maxLength={80}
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

        <select
          aria-label={t('filters.country')}
          className={SELECT}
          value={filters.countryId ?? ''}
          onChange={(event) =>
            setFilter({
              countryId: Number(event.target.value) || undefined,
              provinceId: undefined,
            })
          }
        >
          <option value="">{t('filters.allCountries')}</option>
          {countries.data?.map((country) => (
            <option key={country.id} value={country.id}>
              {locationDisplayName(country, locale)}
            </option>
          ))}
        </select>

        <select
          aria-label={t('filters.province')}
          className={SELECT}
          value={filters.provinceId ?? ''}
          disabled={!filters.countryId}
          onChange={(event) =>
            setFilter({ provinceId: Number(event.target.value) || undefined })
          }
        >
          <option value="">{t('filters.allProvinces')}</option>
          {provinces.data?.map((province) => (
            <option key={province.id} value={province.id}>
              {locationDisplayName(province, locale)}
            </option>
          ))}
        </select>

        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11"
            onClick={() => {
              setSearch('');
              onFiltersChange({});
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
              <CityList cities={data.items} onEdit={(city) => onEdit(city.id)} />
              <div className="pt-6">
                <Pagination
                  itemPerPage={PAGE_SIZE}
                  page={(filters.page ?? 0) + 1}
                  totalCount={data.meta.total}
                  onNavigate={(page) => {
                    onFiltersChange({ ...filters, page: page - 1 });
                    return '#';
                  }}
                />
              </div>
            </>
          )}
        </DataView>
        {data && !data.items.length && !hasFilters && (
          <div className="mt-4 flex justify-center">
            <Button variant="outline" className="min-h-11" onClick={onOpenImport}>
              {t('openImport')}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
