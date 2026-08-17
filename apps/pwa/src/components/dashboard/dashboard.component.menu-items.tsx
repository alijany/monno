'use client';

import { Button, Dropdown } from "@/ui/atoms";
import { IconLogout, IconPhone, IconReplace, IconUserFilled } from "@tabler/icons-react";
import { Link, usePathname } from "@/i18n/i18n.navigation";
import { useTranslations } from "next-intl";
import React from "react";
import { isActivePlatformRole } from "../auth/auth.constants.roles";
import { useAuth } from "../auth/auth.context.provider";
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
  const t = useTranslations('dashboard.routes');
  const tRoles = useTranslations('dashboard.roles');
  const tShell = useTranslations('dashboard.shell');
  const { logout, hasAnyRole, user, selectedRole, setSelectedRole } = useAuth();

  // Platform roles only: the switcher is about who you are on the platform,
  // and an agency membership is not one of those hats — the agency panel is
  // where that identity shows up.
  const userRoles = user?.roles?.filter(isActivePlatformRole).map(r => ({
    label: tRoles(r.role),
    value: r
  })) || [];

  if (!selectedRole)
    return null;

  return (
    <nav className={className}>
      <Dropdown
        items={userRoles}
        value={selectedRole}
        getKey={(item, index) => item?.id ?? index}
        onChange={(value) => setSelectedRole(value)}
        renderButton={() => (
          <div className="flex items-center gap-3 cursor-pointer w-full p-3 rounded-2xl border border-line">
            <div className="p-2.5 bg-slate-50 rounded-xl">
              <IconUserFilled className="text-slate-700 size-6" />
            </div>
            <div className="flex flex-col items-start grow">
              <div dir="ltr" className="text-slate-800">{user?.phone}</div>
              <div className="text-[12px] text-slate-400 max-w-28 truncate">
                {tRoles(selectedRole.role)}
              </div>
            </div>
            <Button variant="ghost" className="!px-2">
              <IconReplace size={20} />
            </Button>
          </div>
        )}
        placeholder={tShell('selectRole')}
        variant="outline"
        className="w-full"
        buttonClassName="text-right"
      />

      <div className="flex flex-col overflow-auto  my-6">
        {routeGroups.map((group, index) => {
          // Filter routes based on user roles and selected role
          const filteredRoutes = group.routes.filter(route =>
            !route.roles ||
            (selectedRole ? route.roles.some(role => role === selectedRole.role) : hasAnyRole(route.roles))
          );

          // Only show group if it has at least one route the user can access
          if (filteredRoutes.length === 0) return null;

          return (
            <React.Fragment key={index}>
              <div className="mb-4">
                {/* <div className="text-gray-500 text-sm font-medium mb-2">{group.label}</div> */}
                {filteredRoutes.map((route) => (
                  <Link
                    key={route.href}
                    href={route.href}
                    onClick={onClose}
                    className={`${itemClassName} flex gap-2 items-center p-2 rounded-lg mb-1 transition-colors duration-200 ease-out ${pathname === route.href ? "bg-primary-50 text-primary-700 font-semibold" : "text-slate-700 hover:bg-canvas"}`}
                  >
                    {route.icon && route.icon}
                    <div>{t(route.labelKey)}</div>
                  </Link>
                ))}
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

      <div className="grow flex items-end">
        <a href="tel:+989104007068" className="block w-full">
          <Button variant="outline" className="w-full gap-2">
            <span dir="ltr">0910 400 7068</span>
            <IconPhone size={20} />
          </Button>
        </a>
      </div>
    </nav>
  );
}
