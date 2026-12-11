'use client';

import { cn } from "@/libs/style/style.util.helpers";
import { Link, usePathname } from "@/i18n/i18n.navigation";
import { useFormatter, useTranslations } from "next-intl";
import React from "react";
import { BOTTOM_NAV_LIMIT, bottomNavRoutes, RouteItems } from "./dashboard.constants.route-groups";
import { useNavBadges } from "./dashboard.hook.use-nav-badges";
import { isUnderRoute, useWorkspace } from "./dashboard.hook.use-workspace";

/**
 * Mobile Bottom Navigation Bar Component
 * Displays key navigation items at the bottom of the screen on mobile devices
 * Hidden on desktop (lg+ screens)
 */
export const BottomNavBar: React.FC = () => {
  // Locale-aware: returns the path without the `/en` prefix.
  const pathname = usePathname();
  const format = useFormatter();
  const t = useTranslations('dashboard.routes');
  const tShell = useTranslations('dashboard.shell');
  const { active, isRouteVisible } = useWorkspace();
  const badges = useNavBadges(active, isRouteVisible);

  const visibleItems = bottomNavRoutes[active ?? 'none']
    // The same predicate `MenuItems` applies to the drawer.
    .filter(isRouteVisible)
    // The bar's shape is part of the contract; a longer list would silently
    // shrink every target rather than fail.
    .slice(0, BOTTOM_NAV_LIMIT);

  // The deepest match only: every partner page lives under the partner's
  // Overview, and both can be in the bar. The dashboard root matches itself alone.
  const activeHref = visibleItems
    .map((item) => item.href)
    .filter((href) =>
      href === RouteItems.dashboard.href ? pathname === href : isUnderRoute(pathname, href))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-line z-40">
      <div className="max-w-6xl mx-auto px-2 py-2">
        <div className="flex justify-around items-center gap-1">
          {visibleItems.map((item) => {
            const isActive = item.href === activeHref;
            const badge = badges[item.href];

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  // Five fit a 360px phone: each takes an equal share and keeps its
                  // label on one line.
                  "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 rounded-lg transition-colors duration-200 ease-out",
                  isActive
                    ? "bg-primary-50 text-primary-700"
                    : "text-slate-600 hover:bg-canvas"
                )}
              >
                <div className={cn(
                  "relative transition-transform",
                  isActive && "scale-110"
                )}>
                  {item.icon}
                  {!!badge && (
                    <span
                      aria-hidden
                      className="absolute -top-1.5 -end-2.5 min-w-[1.125rem] rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-[1.125rem] text-primary-ink ring-2 ring-white"
                    >
                      {format.number(badge)}
                    </span>
                  )}
                </div>
                <span className={cn(
                  "max-w-full truncate text-xs font-medium",
                  isActive && "font-semibold"
                )}>
                  {t(item.labelKey)}
                  {!!badge && (
                    <span className="sr-only">
                      {tShell('waitingBadge', { count: badge })}
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
