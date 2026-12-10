'use client';

import { IconLogout } from "@tabler/icons-react";
import { Link, usePathname } from "@/i18n/i18n.navigation";
import { useFormatter, useTranslations } from "next-intl";
import React from "react";
import { useAuth } from "../auth/auth.context.provider";
import { ContextSwitcher } from "./dashboard.component.context-switcher";
import { accountRoutes, workspaceRoutes } from "./dashboard.constants.route-groups";
import { useNavBadges } from "./dashboard.hook.use-nav-badges";
import { useWorkspace } from "./dashboard.hook.use-workspace";

interface MenuItemsProps {
  className?: string;
  itemClassName?: string;
  onClose?: () => void;
}

export function MenuItems({ className, itemClassName, onClose }: MenuItemsProps) {
  // Locale-aware `usePathname` — it strips the `/en` prefix, so the active-route
  // comparisons below keep working in every language.
  const pathname = usePathname();
  const t = useTranslations('dashboard.routes');
  const tShell = useTranslations('dashboard.shell');
  const { logout, selectedRole } = useAuth();
  const { active, isRouteVisible } = useWorkspace();
  const badges = useNavBadges(active, isRouteVisible);
  const format = useFormatter();

  if (!selectedRole)
    return null;

  return (
    <nav className={className}>
      {/* Identity, workspace and tenant in one control. Switching either
          navigates, so the drawer closes with it. */}
      <ContextSwitcher onSelect={onClose} />

      <div className="flex flex-col overflow-auto  my-6">
        {[active ? workspaceRoutes[active] : [], accountRoutes].map((routes, index) => {
          const filteredRoutes = routes.filter(isRouteVisible);

          // Only show group if it has at least one route the user can access
          if (filteredRoutes.length === 0) return null;

          return (
            <React.Fragment key={index}>
              <div className="mb-4">
                {filteredRoutes.map((route) => {
                  const routePath = route.href.split('?')[0];
                  const isActive = pathname === routePath;
                  const badge = badges[route.href];
                  return (
                  <Link
                    key={route.href}
                    href={route.href}
                    onClick={onClose}
                    className={`${itemClassName} flex gap-2 items-center p-2 rounded-lg mb-1 transition-colors duration-200 ease-out ${isActive ? "bg-primary-50 text-primary-700 font-semibold" : "text-slate-700 hover:bg-canvas"}`}
                  >
                    {route.icon && route.icon}
                    <div>{t(route.labelKey)}</div>
                    {!!badge && (
                      <span className="ms-auto rounded-full bg-primary px-2 text-[11px] font-semibold leading-5 text-primary-ink">
                        <span aria-hidden>{format.number(badge)}</span>
                        <span className="sr-only">{tShell('waitingBadge', { count: badge })}</span>
                      </span>
                    )}
                  </Link>
                  );
                })}
              </div>
              <div className="border-b border-b-line mb-4" />
            </React.Fragment>
          );
        })}

        <button
          type="button"
          onClick={() => {
            logout();
            onClose?.();
          }}
          className={`${itemClassName} flex gap-2 items-center text-red-600 p-2 rounded-lg w-full text-start transition-colors duration-200 ease-out hover:bg-canvas`}
        >
          <IconLogout className="size-5" />
          <div>{tShell('logout')}</div>
        </button>
      </div>
    </nav>
  );
}
