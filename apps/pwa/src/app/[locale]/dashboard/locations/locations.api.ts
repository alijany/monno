import { useSwrHelper, useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, patchFetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import { useEffect, useRef } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AdminCitiesResponse,
  AdminCityDetail,
  AdminCityFilters,
  AdminCountry,
  isActiveImport,
  LocationImportRun,
  SaveCityDto,
  SearchPriority,
  SearchReport,
  StartImportResponse,
} from './locations.types';

const CITIES = '/locations/admin/cities';
const COUNTRIES = '/locations/admin/countries';
const IMPORTS = '/locations/admin/imports';
const SEARCHES = '/locations/admin/searches';

export function useAdminCities(filters: AdminCityFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return useSwrHelper(useSWR<AdminCitiesResponse>(`${CITIES}?${query}`, fetcher));
}

/**
 * One city for the edit form. Never revalidated behind an open form: the form
 * compares against what it loaded to send only what the reader changed.
 */
export function useAdminCity(id: number | undefined) {
  const swr = useSWR<AdminCityDetail>(id ? `${CITIES}/${id}` : null, fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    // Closing the form clears this entry; reopening at once must still fetch.
    dedupingInterval: 0,
  });
  return useSwrHelper(swr);
}

export function useCreateCity() {
  return useSwrMutationHelper(
    useSWRMutation(CITIES, postFetcher<SaveCityDto, AdminCityDetail>),
  );
}

export function useUpdateCity(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(`${CITIES}/${id}`, patchFetcher<SaveCityDto, AdminCityDetail>),
  );
}

export function useAdminCountries() {
  return useSwrHelper(useSWR<AdminCountry[]>(COUNTRIES, fetcher));
}

/** Any country's priority; the id travels with each call, not the hook. */
export function useUpdateCountryPriority() {
  return useSwrMutationHelper(
    useSWRMutation(
      COUNTRIES,
      (_key: string, { arg }: { arg: { id: number; searchPriority: SearchPriority } }) =>
        patchFetcher<{ searchPriority: SearchPriority }, AdminCountry>(
          `${COUNTRIES}/${arg.id}`,
          { arg: { searchPriority: arg.searchPriority } },
        ),
      // The list keeps the value the row now shows; no refetch of ~250 rows.
      { populateCache: false, revalidate: false },
    ),
  );
}

/**
 * Recent runs, newest first; polls while one is active. When the active run
 * ends, everything read from the catalogue is refetched — the list, and the
 * country and province lookups an import just filled.
 */
export function useLocationImports() {
  const { mutate } = useSWRConfig();
  const swr = useSWR<LocationImportRun[]>(IMPORTS, fetcher, {
    refreshInterval: (runs) => (isActiveImport(runs?.[0]) ? 2000 : 0),
  });

  const active = isActiveImport(swr.data?.[0]);
  const wasActive = useRef(false);
  useEffect(() => {
    if (wasActive.current && !active) {
      void mutate(
        (key) =>
          typeof key === 'string' &&
          key.startsWith('/locations/') &&
          key !== IMPORTS,
      );
    }
    wasActive.current = active;
  }, [active, mutate]);

  return useSwrHelper(swr);
}

export function useStartImport() {
  return useSwrMutationHelper(
    useSWRMutation(
      IMPORTS,
      postFetcher<{ countryIso2?: string }, StartImportResponse>,
    ),
  );
}

export function useSearchReport() {
  return useSwrHelper(useSWR<SearchReport>(SEARCHES, fetcher));
}
