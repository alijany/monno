import { useSwrHelper, useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, patchFetcher, postFetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import type { NamadPreview, NamadReview, NamadRun, NamadRunSummary } from './hotels.namad.types';
import {
  AdminHotel,
  AdminHotelDetail,
  AdminHotelFilters,
  AdminHotelsResponse,
  HotelMatchReason,
  SaveHotelDto,
  UnmatchedTourOptionsResponse,
} from './hotels.types';

const HOTELS = '/hotels/admin';
const NAMAD = `${HOTELS}/namad`;
const NAMAD_RUNS = `${NAMAD}/runs`;

export function useNamadHistory() {
  return useSwrHelper(useSWR<NamadRunSummary[]>(NAMAD_RUNS, fetcher, {
    refreshInterval: (runs) => runs?.some((run) => run.status === 'applying') ? 1500 : 0,
  }));
}

export function useNamadRun(id?: number) {
  return useSwrHelper(useSWR<NamadRun>(id ? `${NAMAD_RUNS}/${id}` : null, fetcher, {
    refreshInterval: (run) => run?.status === 'applying' ? 1000 : 0,
  }));
}

export function previewNamad(snapshot: unknown) {
  return postFetcher<unknown, NamadPreview>(`${NAMAD}/preview`, { arg: snapshot });
}

export function saveNamadRun(snapshot: unknown) {
  return postFetcher<unknown, NamadRun>(NAMAD_RUNS, { arg: snapshot });
}

export function changeNamadRun(id: number, action: 'confirm' | 'cancel' | 'retry') {
  return postFetcher<undefined, NamadRun>(`${NAMAD_RUNS}/${id}/${action}`, { arg: undefined });
}

export function reviewNamadRow(id: number, index: number, decision: NamadReview) {
  return patchFetcher<NamadReview, NamadRun>(`${NAMAD_RUNS}/${id}/rows/${index}`, { arg: decision });
}

export function useAdminHotels(filters: AdminHotelFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return useSwrHelper(useSWR<AdminHotelsResponse>(`${HOTELS}?${query}`, fetcher));
}

/**
 * One hotel for the edit form. Never revalidated behind an open form: the form
 * compares against what it loaded to send only what the admin changed.
 */
export function useAdminHotel(id: number | undefined) {
  const swr = useSWR<AdminHotelDetail>(id ? `${HOTELS}/${id}` : null, fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    // Closing the form clears this entry; reopening at once must still fetch.
    dedupingInterval: 0,
  });
  return useSwrHelper(swr);
}

export function useCreateHotel() {
  return useSwrMutationHelper(
    useSWRMutation(HOTELS, postFetcher<SaveHotelDto, AdminHotelDetail>),
  );
}

export function useUpdateHotel(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(`${HOTELS}/${id}`, patchFetcher<SaveHotelDto, AdminHotelDetail>),
  );
}

/**
 * Other hotels that already use one of `names`, read once when the admin
 * saves. When editing, the hotel's own current names are not reported.
 */
export function fetchHotelDuplicates(names: string[], excludeId?: number) {
  const query = new URLSearchParams();
  for (const name of names) query.append('names', name);
  if (excludeId) query.set('excludeId', String(excludeId));
  return fetcher<AdminHotel[]>(`${HOTELS}/duplicates?${query}`);
}

/** Share an agency's pending proposal with every agency. */
export function approveHotel(id: number) {
  return postFetcher<undefined, AdminHotelDetail>(`${HOTELS}/${id}/approve`, {
    arg: undefined,
  });
}

/**
 * Record that a pending proposal is an existing hotel. Tour options that
 * selected it move to the survivor and keep their own text and identity.
 */
export function linkHotel(id: number, survivorId: number) {
  return postFetcher<{ survivorId: number }, AdminHotelDetail>(
    `${HOTELS}/${id}/link`,
    { arg: { survivorId } },
  );
}

/**
 * Shared hotels a proposal may be the same property as: those answering to
 * one of its names, or, once the admin searches, those matching `q`.
 */
export function useLinkCandidates(hotel: AdminHotelDetail, q: string) {
  const query = new URLSearchParams();
  if (q) {
    query.set('q', q);
    query.set('status', 'approved');
    query.set('limit', '8');
  } else {
    for (const name of [hotel.name, hotel.nameFa, hotel.nameEn]) {
      if (name) query.append('names', name);
    }
    query.set('excludeId', String(hotel.id));
  }
  const swr = useSWR<AdminHotel[]>(
    q ? `${HOTELS}?${query}` : `${HOTELS}/duplicates?${query}`,
    async (url: string) => {
      const found = await fetcher<AdminHotel[] | AdminHotelsResponse>(url);
      const items = Array.isArray(found) ? found : found.items;
      return items.filter((item) => item.status === 'approved');
    },
    { keepPreviousData: true },
  );
  return useSwrHelper(swr);
}

/** Crawled tour options the catalog could not link, with the reason. */
export function useUnmatchedTourOptions(filters: {
  reason?: HotelMatchReason;
  limit: number;
  offset: number;
}) {
  const query = new URLSearchParams({
    limit: String(filters.limit),
    offset: String(filters.offset),
  });
  if (filters.reason) query.set('reason', filters.reason);
  return useSwrHelper(
    useSWR<UnmatchedTourOptionsResponse>(`/tours/hotel-matches?${query}`, fetcher),
  );
}
