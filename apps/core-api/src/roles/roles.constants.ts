/**
 * Every role in the system, in one enum, distinguished by scope rather than by
 * table: a row in `RolesEntity` is a *platform* role when its `agency` is null
 * and an *agency membership* when it is set.
 *
 * Agency roles are prefixed on purpose. In a table that holds both kinds, a
 * bare `owner` is a value whose meaning depends on another column, and every
 * later reader has to go and check which one.
 */
export enum Role {
  // Platform-wide — `agency` must be null.
  ADMIN = 'admin',
  USER = 'user',
  // Agency-scoped — `agency` is required.
  AGENCY_OWNER = 'agency_owner',
  AGENCY_MEMBER = 'agency_member',
}

/** The roles that require an agency. The single source for that distinction. */
export const AGENCY_ROLES = [Role.AGENCY_OWNER, Role.AGENCY_MEMBER] as const;

export type AgencyRole = (typeof AGENCY_ROLES)[number];

export const isAgencyRole = (role: Role): role is AgencyRole =>
  (AGENCY_ROLES as readonly Role[]).includes(role);

export const RoleLabels: Record<Role, string> = {
  [Role.ADMIN]: 'Admin',
  [Role.USER]: 'User',
  [Role.AGENCY_OWNER]: 'Agency owner',
  [Role.AGENCY_MEMBER]: 'Agency member',
};

export const Roles = Object.values(Role);
