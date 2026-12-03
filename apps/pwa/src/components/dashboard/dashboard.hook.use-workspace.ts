'use client';

import { useMyPartner } from '@/app/[locale]/dashboard/partner/partner.api';
import { useProductCapabilities } from '@/components/product-capabilities/product-capabilities.api';
import { usePathname } from '@/i18n/i18n.navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { isActivePlatformRole, Role } from '../auth/auth.constants.roles';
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
/** What agency setup needs, and all an account without a membership is offered. */
const agencySetupRoutes: RouteItem[] = [RouteItems.dashboard, RouteItems.agency];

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
 * may offer. The route decides the active one even when the account does not
 * have it yet, because agency setup and the first partner application start on
 * those pages.
 */
export function useWorkspace() {
  const pathname = usePathname();
  const { instagramAvailable } = useProductCapabilities();
  const { user, agencyMemberships, hasAnyRole, selectedRole, setSelectedRole } = useAuth();

  const platformRole = (name: Role) =>
    user?.roles?.find((role) => isActivePlatformRole(role) && role.role === name);
  const adminRole = platformRole(Role.ADMIN);
  const userRole = platformRole(Role.USER);

  const { data, isLoading: isPartnerLoading } = useMyPartner(!!userRole);
  const partner = userRole ? data?.partner : null;
  const hasAgency = agencyMemberships.length > 0;

  // In the order a shared page falls back to.
  const workspaces: Workspace[] = [];
  if (adminRole) workspaces.push('admin');
  if (hasAgency) workspaces.push('agency');
  if (partner) workspaces.push('partner');

  const stored = useSyncExternalStore(subscribeToNothing, getLastWorkspace, () => null);
  const remembered =
    workspaces.find((workspace) => workspace === stored) ??
    // Trusted until the application answers, so the menu does not flash another
    // workspace first.
    (stored === 'partner' && userRole && isPartnerLoading ? 'partner' : undefined);

  const fromRoute = routeWorkspace(pathname);
  const active = fromRoute ?? remembered ?? workspaces[0] ?? null;

  useEffect(() => {
    if (fromRoute) setLastWorkspace(fromRoute);
  }, [fromRoute]);

  // Analytics still reads the selected role, so it follows the workspace. Left
  // alone while empty: that is a sign-out in progress.
  const workspaceRole = active === 'admin' ? adminRole : userRole;
  useEffect(() => {
    if (selectedRole && workspaceRole && selectedRole.id !== workspaceRole.id) {
      setSelectedRole(workspaceRole);
    }
  }, [selectedRole, workspaceRole, setSelectedRole]);

  /** Never offer a destination the reader cannot open. */
  const isRouteVisible = (route: RouteItem) => {
    if (!instagramAvailable && instagramRoutes.includes(route)) return false;
    if (route.roles && !hasAnyRole(route.roles)) return false;
    if (route === RouteItems.storefront) return partner?.status === 'approved';
    if (!hasAgency && workspaceRoutes.agency.includes(route)) {
      return agencySetupRoutes.includes(route);
    }
    return true;
  };

  return { active, workspaces, isRouteVisible };
}
