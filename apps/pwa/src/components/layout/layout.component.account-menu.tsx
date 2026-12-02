'use client';

import { useMyPartner } from '@/app/[locale]/dashboard/partner/partner.api';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react';
import { IconLogout, IconUser } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { isActivePlatformRole, Role } from '../auth/auth.constants.roles';
import { useAuth } from '../auth/auth.context.provider';

const itemClass =
  'flex min-h-11 w-full items-center gap-2 px-4 py-2 text-start text-sm text-slate-700 data-[focus]:bg-canvas data-[focus]:text-slate-900';

/**
 * The signed-in visitor's menu on public pages. Every account can book, so
 * bookings and profile come first; a panel is listed only when the account has
 * it. This is navigation, not access control: the API decides what opens.
 */
export function AccountMenu() {
  const t = useTranslations('nav');
  const { user, agencyMemberships, setSelectedRole, logout } = useAuth();

  const platformRole = (name: Role) =>
    user?.roles?.find((role) => isActivePlatformRole(role) && role.role === name);
  const adminRole = platformRole(Role.ADMIN);
  const userRole = platformRole(Role.USER);

  // Partnership is an application, not a role. Any application keeps its link,
  // because a pending or rejected applicant still needs the status page.
  const { data } = useMyPartner(!!userRole);
  const hasAgency = agencyMemberships.length > 0;
  const hasPartner = !!userRole && !!data?.partner;

  return (
    <Menu as="div" className="relative">
      <MenuButton
        aria-label={t('account')}
        className="flex min-h-10 items-center gap-3 rounded-full border border-line bg-white px-3 text-slate-700 shadow-sm transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 lg:px-4"
      >
        <span className="hidden text-sm lg:block">{t('account')}</span>
        <IconUser size={20} aria-hidden />
      </MenuButton>

      <MenuItems className="absolute end-0 z-40 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-lift focus:outline-none">
        <MenuItem as={Link} href="/orders" className={itemClass}>
          {t('myBookings')}
        </MenuItem>
        <MenuItem as={Link} href="/dashboard/profile" className={itemClass}>
          {t('profile')}
        </MenuItem>

        {(hasAgency || hasPartner || adminRole) && (
          <MenuSeparator className="my-1 border-t border-line" />
        )}
        {hasAgency && (
          <MenuItem as={Link} href="/dashboard" className={itemClass}>
            {t('agencyPanel')}
          </MenuItem>
        )}
        {/* The dashboard sidebar follows the selected role, so each of these
            selects the one its destination belongs to. */}
        {hasPartner && (
          <MenuItem
            as={Link}
            href="/dashboard/partner"
            onClick={() => setSelectedRole(userRole)}
            className={itemClass}
          >
            {t('partnerPanel')}
          </MenuItem>
        )}
        {adminRole && (
          <MenuItem
            as={Link}
            href="/dashboard/agencies"
            onClick={() => setSelectedRole(adminRole)}
            className={itemClass}
          >
            {t('adminPanel')}
          </MenuItem>
        )}

        <MenuSeparator className="my-1 border-t border-line" />
        <MenuItem as="button" type="button" onClick={logout} className={cn(itemClass, 'text-red-600 data-[focus]:text-red-700')}>
          <IconLogout className="size-4" aria-hidden />
          {t('signOut')}
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
