'use client';

import { useProductCapabilities } from '@/components/product-capabilities/product-capabilities.api';

import { cn } from "@/libs/style/style.util.helpers";
import { Link, usePathname } from "@/i18n/i18n.navigation";
import { useTranslations } from "next-intl";
import React from "react";
import { Role } from "../auth/auth.constants.roles";
import { useAuth } from "../auth/auth.context.provider";
import { BOTTOM_NAV_LIMIT, bottomNavRoutes, RouteItems } from "./dashboard.constants.route-groups";

/**
 * Mobile Bottom Navigation Bar Component
 * Displays key navigation items at the bottom of the screen on mobile devices
 * Hidden on desktop (lg+ screens)
 */
export const BottomNavBar: React.FC = () => {
  // Locale-aware: returns the path without the `/en` prefix.
  const pathname = usePathname();
  const { instagramAvailable } = useProductCapabilities();
  const t = useTranslations('dashboard.routes');
  const { hasAnyRole, selectedRole } = useAuth();

  // Which five destinations this reader actually works in. One shared list used
  // to be filtered down per role, which left an agency with the three items that
  // survived — Dashboard, Profile, Notifications — while «تورهای من» and the
  // planner stayed behind the drawer.
  const isAdmin = selectedRole
    ? selectedRole.role === Role.ADMIN
    : hasAnyRole([Role.ADMIN]);

  const visibleItems = (isAdmin ? bottomNavRoutes.admin : bottomNavRoutes.agency)
    // The same role predicate `MenuItems` applies to the drawer: a route the
    // reader cannot open must never be offered here either, whatever the list
    // above says.
    .filter(item => instagramAvailable || !['/dashboard/planner', '/dashboard/inbox'].includes(item.href))
    .filter(item =>
      !item.roles ||
      (selectedRole
        ? item.roles.some(role => role === selectedRole.role)
        : hasAnyRole(item.roles))
    )
    // The bar's shape is part of the contract; a longer list would silently
    // shrink every target rather than fail.
    .slice(0, BOTTOM_NAV_LIMIT);

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-line z-40">
      <div className="max-w-6xl mx-auto px-2 py-2">
        <div className="flex justify-around items-center">
          {visibleItems.map((item) => {
            const itemPath = item.href.split('?')[0];
            // Match exact path or check if current path is a sub-path (except for dashboard root)
            const isActive = pathname === itemPath ||
              (itemPath !== RouteItems.dashboard.href && pathname.startsWith(itemPath));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 px-3 py-2 rounded-lg transition-colors duration-200 ease-out min-w-[4rem]",
                  isActive
                    ? "bg-primary-50 text-primary-700"
                    : "text-slate-600 hover:bg-canvas"
                )}
              >
                <div className={cn(
                  "transition-transform",
                  isActive && "scale-110"
                )}>
                  {item.icon}
                </div>
                <span className={cn(
                  "text-xs font-medium",
                  isActive && "font-semibold"
                )}>
                  {t(item.labelKey)}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
