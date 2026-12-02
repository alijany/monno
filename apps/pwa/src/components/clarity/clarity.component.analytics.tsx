'use client';

import { useAuth } from '@/components/auth/auth.context.provider';
import { identifyUser, initClarity, setCustomTags } from '@/components/clarity/clarity.service.init';
import { useEffect } from 'react';

export function ClarityAnalytics() {
  const { user, selectedRole, isAuthenticated } = useAuth();

  // Whether this deployment reports at all is decided inside the service, from
  // `clarityProjectId` in `config/features.config.ts`.
  useEffect(() => {
    initClarity();
  }, []);

  // Update user identification and custom tags when auth state changes
  useEffect(() => {
    if (user && isAuthenticated && selectedRole) {
      // Identify user for session tracking
      identifyUser({
        userId: user.id?.toString(),
        roles: user.roles?.map(role => role.role) || [],
        selectedRole: selectedRole.role,
        invitationStatus: selectedRole.invitationStatus
      });

      // Set custom tags for user segmentation
      setCustomTags({
        userRole: selectedRole.role,
        roleStatus: selectedRole.invitationStatus,
        isAuthenticated: true,
        profileComplete: user.firstName && user.lastName ? true : false,
        userType: user.roles && user.roles.length > 1 ? 'multi_role' : 'single_role',
        totalRoles: user.roles?.length || 0,
        hasProfile: user.firstName && user.lastName ? 'yes' : 'no'
      });
    } else if (!isAuthenticated) {
      // Set guest user tags
      setCustomTags({
        userRole: 'guest',
        roleStatus: 'none',
        isAuthenticated: false,
        profileComplete: false,
        userType: 'guest',
        totalRoles: 0,
        hasProfile: 'no'
      });
    }
  }, [user, selectedRole, isAuthenticated]);

  return null;
}
