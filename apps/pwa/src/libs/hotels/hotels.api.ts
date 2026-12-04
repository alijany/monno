'use client';

import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import { CatalogHotel, HotelPickerScope } from './hotels.types';

/**
 * The hotel picker's search. With text it searches every city, the tour's
 * destination first; without text it lists the destination's hotels. Pass the
 * debounced text; with neither nothing is requested.
 */
export function useHotelSearch(
  scope: HotelPickerScope,
  q: string,
  cityId?: number,
) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (cityId) params.set('cityId', String(cityId));
  if (scope.kind === 'admin' && scope.agencyId) {
    params.set('agencyId', String(scope.agencyId));
  }
  const path = scope.kind === 'admin' ? '/hotels/admin/catalog' : '/hotels/me';
  const swr = useSWR<CatalogHotel[]>(
    q || cityId ? `${path}?${params}` : null,
    fetcher,
    { keepPreviousData: true },
  );
  return useSwrHelper(swr);
}

/**
 * Add a hotel the agency could not find. Selectable by them at once; repeating
 * it returns the same pending proposal instead of a second one.
 */
export function proposeHotel(name: string, cityId: number) {
  return postFetcher<{ name: string; cityId: number }, CatalogHotel>(
    '/hotels/me/proposals',
    { arg: { name, cityId } },
  );
}
