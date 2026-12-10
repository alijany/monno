'use client';

import { useAgencyBookings } from '@/app/[locale]/dashboard/bookings/bookings.api';
import { RouteItem, RouteItems } from './dashboard.constants.route-groups';
import { Workspace } from './dashboard.utils.last-workspace';

/** Often enough for a 24-hour decision window, without polling per screen. */
const REFRESH_MS = 2 * 60 * 1000;

/**
 * Counts the shell shows beside a destination, by href. Only bookings waiting
 * on the agency carry one: they are the only list with a deadline the agency
 * can miss. The read is the list's own (`view=action`), so a decision anywhere
 * refreshes it through `useRefreshBookings`.
 */
export function useNavBadges(
  active: Workspace | null,
  isRouteVisible: (route: RouteItem) => boolean,
): Partial<Record<string, number>> {
  const enabled = active === 'agency' && isRouteVisible(RouteItems.bookings);
  const { data } = useAgencyBookings({ view: 'action' }, 1, enabled, {
    refreshInterval: REFRESH_MS,
  });
  return enabled && data ? { [RouteItems.bookings.href]: data.counts.action } : {};
}
