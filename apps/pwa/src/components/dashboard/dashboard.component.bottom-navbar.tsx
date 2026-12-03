'use client';

import { cn } from "@/libs/style/style.util.helpers";
import { Link, usePathname } from "@/i18n/i18n.navigation";
import { useTranslations } from "next-intl";
import React from "react";
import { BOTTOM_NAV_LIMIT, bottomNavRoutes, RouteItems } from "./dashboard.constants.route-groups";
import { isUnderRoute, useWorkspace } from "./dashboard.hook.use-workspace";

/**
 * Mobile Bottom Navigation Bar Component
 * Displays key navigation items at the bottom of the screen on mobile devices
 * Hidden on desktop (lg+ screens)
 */
export const BottomNavBar: React.FC = () => {
  // Locale-aware: returns the path without the `/en` prefix.
  const pathname = usePathname();
  const t = useTranslations('dashboard.routes');
  const { active, isRouteVisible } = useWorkspace();

  const visibleItems = bottomNavRoutes[active ?? 'none']
    // The same predicate `MenuItems` applies to the drawer.
    .filter(isRouteVisible)
    // The bar's shape is part of the contract; a longer list would silently
    // shrink every target rather than fail.
    .slice(0, BOTTOM_NAV_LIMIT);

  // The deepest match only: Storefront lives under Sales partnership, and both
  // can be in the bar. The dashboard root matches itself alone.
  const activeHref = visibleItems
    .map((item) => item.href)
    .filter((href) =>
      href === RouteItems.dashboard.href ? pathname === href : isUnderRoute(pathname, href))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-line z-40">
      <div className="max-w-6xl mx-auto px-2 py-2">
        <div className="flex justify-around items-center">
          {visibleItems.map((item) => {
            const isActive = item.href === activeHref;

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
