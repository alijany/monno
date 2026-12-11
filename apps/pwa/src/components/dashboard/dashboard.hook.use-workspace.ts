'use client';

import { useMyPartner } from '@/app/[locale]/dashboard/partner/partner.api';
import { useProductCapabilities } from '@/components/product-capabilities/product-capabilities.api';
import { usePathname } from '@/i18n/i18n.navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { Role } from '../auth/auth.constants.roles';
import { useAuth } from '../auth/auth.context.provider';
import { RouteItem, RouteItems, workspaceRoutes } from './dashboard.constants.route-groups';
import { getLastWorkspace, setLastWorkspace, Workspace } from './dashboard.utils.last-workspace';

/** Whole segments only, so `/dashboard/partners` is not under `/dashboard/partner`. */
export const isUnderRoute = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const allRoutes: RouteItem[] = Object.values(RouteItems);
const adminRoutes = allRoutes.filter(
  (route) => route.roles && route.roles.every((role) => role === Role.ADMIN),
);
const sharedRoutes: RouteItem[] = [RouteItems.profile, RouteItems.notifications];
const instagramRoutes: RouteItem[] = [RouteItems.planner, RouteItems.inbox];
/** The partner pages whose API refuses anyone not approved. */
const approvedPartnerRoutes: RouteItem[] = [
  RouteItems.partnerTours,
  RouteItems.storefront,
  RouteItems.partnerSales,
];

/** The workspace a page belongs to; `null` for the pages all of them share. */
function routeWorkspace(pathname: string): Workspace | null {
  const isUnder = (route: RouteItem) => isUnderRoute(pathname, route.href);

  if (isUnder(RouteItems.partner)) return 'partner';
  if (adminRoutes.some(isUnder)) return 'admin';
  if (sharedRoutes.some(isUnder)) return null;
  return 'agency';
}

// Read again on every render; nothing writes it while a shared page is open.
const subscribeToNothing = () => () => {};

/**
 * Which panel is active, which ones the account has, and which routes its menus
 * may offer. A route picks the active workspace only when the account holds it;
 * `refused` names the one it does not hold, which the shell then never shows
 * (docs/engine/e7-public-site.md §Sign-in and landing). Admin routes are
 * refused by `RoleProtectedRoute` before the shell renders, so they are left to
 * it.
 *
 * A workspace is held the way the API admits it: `admin` by the platform role,
 * `agency` by an accepted membership, `partner` by owning a partner, whatever
 * the account's platform roles. Selecting one reads auth state and never
 * writes it (docs/engine/e4-agency-shell.md §2.8).
 */
export function useWorkspace() {
  const pathname = usePathname();
  const { instagramAvailable } = useProductCapabilities();
  const { user, agencyMemberships, hasRole, hasAnyRole } = useAuth();

  const isAdmin = hasRole(Role.ADMIN);
  const isSignedIn = !!user;

  const { data, isLoading: isPartnerLoading } = useMyPartner(isSignedIn);
  const partner = isSignedIn ? data?.partner : null;
  const hasAgency = agencyMemberships.length > 0;

  // In the order a shared page falls back to.
  const workspaces: Workspace[] = [];
  if (isAdmin) workspaces.push('admin');
  if (hasAgency) workspaces.push('agency');
  if (partner) workspaces.push('partner');

  const fromRoute = routeWorkspace(pathname);
  // The partner is still being read: trusted for now, so the menu does not
  // flash another workspace and the page is not refused on a guess.
  const isRouteChecking = fromRoute === 'partner' && isSignedIn && isPartnerLoading;
  const routeHeld = fromRoute && workspaces.includes(fromRoute) ? fromRoute : null;

  let refused: 'agency' | 'partner' | null = null;
  if (fromRoute === 'agency' && !hasAgency) refused = 'agency';
  // Only on a known answer: a failed read is the page's to report, not a refusal.
  if (fromRoute === 'partner' && isSignedIn && data && !data.partner) refused = 'partner';

  const stored = useSyncExternalStore(subscribeToNothing, getLastWorkspace, () => null);
  const remembered =
    workspaces.find((workspace) => workspace === stored) ??
    (stored === 'partner' && isSignedIn && isPartnerLoading ? 'partner' : undefined);

  const active =
    routeHeld ?? (isRouteChecking ? fromRoute : null) ?? remembered ?? workspaces[0] ?? null;

  // Only a confirmed workspace is remembered, never one still being checked.
  useEffect(() => {
    if (routeHeld) setLastWorkspace(routeHeld);
  }, [routeHeld]);

  /** Never offer a destination the reader cannot open. */
  const isRouteVisible = (route: RouteItem) => {
    if (!instagramAvailable && instagramRoutes.includes(route)) return false;
    if (route.roles && !hasAnyRole(route.roles)) return false;
    if (approvedPartnerRoutes.includes(route)) return partner?.status === 'approved';
    if (!hasAgency && workspaceRoutes.agency.includes(route)) return false;
    return true;
  };

  return { active, workspaces, isRouteVisible, isRouteChecking, refused };
}
