'use client';

import { useProductCapabilities } from '@/components/product-capabilities/product-capabilities.api';

import { IconLogout } from "@tabler/icons-react";
import { Link, usePathname } from "@/i18n/i18n.navigation";
import { useTranslations } from "next-intl";
import React from "react";
import { useAuth } from "../auth/auth.context.provider";
import { ContextSwitcher } from "./dashboard.component.context-switcher";
import { routeGroups } from "./dashboard.constants.route-groups";

interface MenuItemsProps {
  className?: string;
  itemClassName?: string;
  onClose?: () => void;
}

export function MenuItems({ className, itemClassName, onClose }: MenuItemsProps) {
  // Locale-aware `usePathname` — it strips the `/en` prefix, so the active-route
  // comparisons below keep working in every language.
  const pathname = usePathname();
  const { instagramAvailable } = useProductCapabilities();
  const t = useTranslations('dashboard.routes');
  const tShell = useTranslations('dashboard.shell');
  const { logout, hasAnyRole, selectedRole } = useAuth();

  if (!selectedRole)
    return null;

  return (
    <nav className={className}>
      {/* Identity and tenant in one control: who you are, and which agency you
          are working in. Switching an agency navigates, so the drawer closes
          with it. */}
      <ContextSwitcher onSelect={onClose} />

      <div className="flex flex-col overflow-auto  my-6">
        {routeGroups.map((group, index) => {
          // Filter routes based on user roles and selected role
          const filteredRoutes = group.routes.filter(route =>
            instagramAvailable || !['/dashboard/planner', '/dashboard/inbox'].includes(route.href)
          ).filter(route =>
            !route.roles ||
            (selectedRole ? route.roles.some(role => role === selectedRole.role) : hasAnyRole(route.roles))
          );

          // Only show group if it has at least one route the user can access
          if (filteredRoutes.length === 0) return null;

          return (
            <React.Fragment key={index}>
              <div className="mb-4">
                {/* <div className="text-gray-500 text-sm font-medium mb-2">{group.label}</div> */}
                {filteredRoutes.map((route) => {
                  const routePath = route.href.split('?')[0];
                  const isActive = pathname === routePath;
                  return (
                  <Link
                    key={route.href}
                    href={route.href}
                    onClick={onClose}
                    className={`${itemClassName} flex gap-2 items-center p-2 rounded-lg mb-1 transition-colors duration-200 ease-out ${isActive ? "bg-primary-50 text-primary-700 font-semibold" : "text-slate-700 hover:bg-canvas"}`}
                  >
                    {route.icon && route.icon}
                    <div>{t(route.labelKey)}</div>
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
