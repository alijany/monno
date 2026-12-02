'use client';

import { fetchMyPartner } from '@/app/[locale]/dashboard/partner/partner.api';
import { useCallback } from 'react';
import { isActivePlatformRole, Role } from './auth.constants.roles';
import { useAuth } from './auth.context.provider';

/**
 * An account's own home, for when nothing it clicked says otherwise: after a
 * plain sign-in, and when a page refuses it
 * (docs/engine/e7-public-site.md §Sign-in and landing).
 */
export function useLandingPath() {
  const { user, agencyMemberships, setSelectedRole } = useAuth();

  return useCallback(async (): Promise<string> => {
    const platformRole = (name: Role) =>
      user?.roles?.find((role) => isActivePlatformRole(role) && role.role === name);

    const adminRole = platformRole(Role.ADMIN);
    if (adminRole) {
      // The sidebar follows the selected role, so an account that also holds
      // `user` must not open the admin queue with a menu that hides it.
      setSelectedRole(adminRole);
      return '/dashboard/agencies';
    }
    if (agencyMemberships.length > 0) return '/dashboard';
    // The partner page admits only `user`, so never send anyone else there.
    if (platformRole(Role.USER)) {
      try {
        const { partner } = await fetchMyPartner();
        if (partner?.status === 'approved') return '/dashboard/partner';
      } catch {
        // Unknown is not a reason to strand a signed-in visitor.
      }
    }
    return '/orders';
  }, [user, agencyMemberships, setSelectedRole]);
}
