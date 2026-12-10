import type { BookingListFilter } from './bookings.types';

/** The list's address: what links from the dashboard and the tour page set. */
export function bookingsListPath({ view, tourId, departureId }: Partial<BookingListFilter>) {
  const params = new URLSearchParams();
  if (view) params.set('view', view);
  if (tourId) params.set('tour', String(tourId));
  if (tourId && departureId) params.set('departure', String(departureId));
  const query = params.toString();
  return query ? `/dashboard/bookings?${query}` : '/dashboard/bookings';
}

/**
 * A same-app dashboard path to return to from a booking, or null. Only
 * `/dashboard…` paths are accepted, so the link cannot be pointed elsewhere.
 */
export function safeReturnPath(from: string | null | undefined) {
  if (!from || from.startsWith('//') || from.includes('\\')) return null;
  return /^\/dashboard(?:[/?]|$)/.test(from) ? from : null;
}

export function bookingHref(reference: string, from?: string) {
  const path = `/dashboard/bookings/${encodeURIComponent(reference)}`;
  return from ? `${path}?${new URLSearchParams({ from })}` : path;
}
