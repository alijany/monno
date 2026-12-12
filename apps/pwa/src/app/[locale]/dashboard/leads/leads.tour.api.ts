'use client';

import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import {
  REFERENCE_PAGE_SIZE,
  ReferenceTour,
  ReferenceTourList,
  TourReferenceState,
} from './leads.tour.types';

/**
 * The agency's own tours, searched across the whole inventory and paged
 * through the API's limit/offset — never filtered from whatever page is
 * already loaded. Nearest departure first, as «تورهای من» orders them.
 */
export function useReferenceTours(
  state: Pick<TourReferenceState, 'q' | 'view' | 'capacity' | 'page'>,
  enabled: boolean,
) {
  const params = new URLSearchParams({
    view: state.view,
    sort: 'departure',
    limit: String(REFERENCE_PAGE_SIZE),
    offset: String(state.page * REFERENCE_PAGE_SIZE),
  });
  if (state.q) params.set('q', state.q);
  if (state.capacity !== 'all') {
    params.set('soldOut', String(state.capacity === 'soldOut'));
  }

  const swr = useSWR<{ items: ReferenceTour[]; total: number }>(
    enabled ? `/tours/me?${params.toString()}` : null,
    fetcher,
    { keepPreviousData: true },
  );
  return {
    ...useSwrHelper(swr),
    data: swr.data as ReferenceTourList | undefined,
    isValidating: swr.isValidating,
  };
}

/**
 * One own tour. Revalidated every time it is opened — a reference that may be
 * read during a phone call must not quietly show yesterday's answer as today's.
 * A failed refresh keeps the last answer, which the view labels as such.
 */
export function useReferenceTour(id: number | null) {
  const swr = useSWR<{ tour: ReferenceTour }>(
    id ? `/tours/me/${id}` : null,
    fetcher,
    {
      revalidateOnMount: true,
      dedupingInterval: 0,
      shouldRetryOnError: false,
      onSuccess: () => {
        if (id) loadedAt.set(id, new Date());
      },
    },
  );
  return {
    ...useSwrHelper(swr),
    isValidating: swr.isValidating,
    /** When the answer on screen last arrived; for labelling a stale one. */
    loadedAt: id ? loadedAt.get(id) : undefined,
  };
}

/**
 * When each tour was last read successfully, for this page session only —
 * it labels a cached answer when its refresh fails, and is never persisted.
 */
const loadedAt = new Map<number, Date>();
