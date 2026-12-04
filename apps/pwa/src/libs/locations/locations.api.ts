import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import {
  CitySearchFilters,
  LocationCity,
  LocationCountry,
  LocationPlace,
  LocationProvince,
  PlaceSearchRecord,
} from './locations.types';

function toQuery(entries: [string, string | number | undefined][]): string {
  const search = new URLSearchParams();
  for (const [key, value] of entries) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

/** Full country list — small and cacheable; `q` narrows it client-side-ish. */
export function useCountries(q?: string) {
  const swr = useSWR<LocationCountry[]>(
    `/locations/countries${toQuery([['q', q]])}`,
    fetcher,
  );
  return useSwrHelper(swr);
}

/** Provinces for one country. `undefined` skips the request (no country picked yet). */
export function useProvinces(countryId: number | undefined) {
  const swr = useSWR<LocationProvince[]>(
    countryId ? `/locations/provinces${toQuery([['countryId', countryId]])}` : null,
    fetcher,
  );
  return useSwrHelper(swr);
}

/**
 * One-shot city lookup for event handlers, where a hook can't be used (e.g.
 * resolving a curated "popular destination" chip on click). Returns the
 * best match only when the name matches exactly — a near-miss falls back to
 * free-text search rather than sending the visitor somewhere they didn't ask
 * for.
 */
export async function findCityByName(
  name: string,
): Promise<LocationCity | undefined> {
  const trimmed = name.trim();
  if (!trimmed) return undefined;
  try {
    const cities = await fetcher<LocationCity[]>(
      `/locations/cities${toQuery([
        ['q', trimmed],
        ['limit', 5],
      ])}`,
    );
    // Results are population-ordered, so the first exact hit is the one a
    // traveler typing that name means.
    return cities?.find(
      (city) => city.nameFa === trimmed || city.nameEn === trimmed,
    );
  } catch {
    // A lookup failure must not break navigation — fall back to text search.
    return undefined;
  }
}

/** Typeahead city search — pass the debounced query, not every keystroke. */
export function useCitySearch(filters: CitySearchFilters) {
  const swr = useSWR<LocationCity[]>(
    `/locations/cities${toQuery([
      ['q', filters.q],
      ['countryId', filters.countryId],
      ['provinceId', filters.provinceId],
      ['limit', filters.limit],
    ])}`,
    fetcher,
  );
  return useSwrHelper(swr);
}

/**
 * Countries and cities in one ranked list, for a destination box. Pass the
 * debounced query; an empty one makes no request.
 */
export function usePlaceSearch(q: string | undefined, limit?: number) {
  const swr = useSWR<LocationPlace[]>(
    q ? `/locations/places${toQuery([['q', q], ['limit', limit]])}` : null,
    fetcher,
  );
  return useSwrHelper(swr);
}

/**
 * Reports how one destination-box search ended (docs/engine/locations.md
 * §Search insights). Fire-and-forget: a failure is swallowed, because
 * recording must never change how searching behaves.
 */
export function recordPlaceSearch(record: PlaceSearchRecord): void {
  postFetcher<PlaceSearchRecord, null>('/locations/places/searches', {
    arg: record,
  }).catch(() => undefined);
}
