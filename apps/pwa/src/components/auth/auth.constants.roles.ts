/**
 * Every role the API can return. A role row is *platform-wide* when it carries
 * no agency, and an *agency membership* when it does — the two live in one
 * table on the server, distinguished by scope rather than by name.
 *
 * Agency roles must never be used to gate navigation here: they say what
 * someone may do inside one agency, not what they are on the platform. What an
 * agency member is allowed to do comes from the permission list on
 * `/agencies/me` (see `dashboard/agency/agency.types.ts`).
 */
export enum Role {
  ADMIN = 'admin',
  USER = 'user',
  AGENCY_OWNER = 'agency_owner',
  AGENCY_MEMBER = 'agency_member',
}

export enum InvitationStatus {
  PENDING = 'pending',
  AWAITING_PROFILE_COMPLETION = 'awaiting_profile_completion',
  ACCEPTED = 'accepted',
}

export type UserSummary = {
  id: number;
  name?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
};

export type RoleType = {
  id: number;
  role: Role;
  invitationStatus: InvitationStatus;
  user?: UserSummary; // Optional populated user summary
  /** Set on agency memberships, absent on platform roles. */
  agency?: number;
  description?: string;
};

export function getRoleName(role: Role): string {
  const roleNames: Record<Role, string> = {
    [Role.ADMIN]: 'ادمین',
    [Role.USER]: 'کاربر',
    [Role.AGENCY_OWNER]: 'مالک آژانس',
    [Role.AGENCY_MEMBER]: 'عضو آژانس',
  };
  return roleNames[role] || role;
}

/** Platform roles only — the rows that decide what the sidebar may offer. */
export const isPlatformRole = (role: RoleType) => !role.agency;

/** A platform role is usable only after its lifecycle has reached accepted. */
export const isActivePlatformRole = (role: RoleType) =>
  isPlatformRole(role) && role.invitationStatus === InvitationStatus.ACCEPTED;

/**
 * An agency the user may actually act for. Only accepted rows count:
 * `AgencyContextGuard` refuses anything else, so a pending invitation offered
 * as a choice is a `404` waiting to happen.
 */
export const isActiveAgencyMembership = (role: RoleType) =>
  !!role.agency && role.invitationStatus === InvitationStatus.ACCEPTED;

export const Roles = Object.values(Role);
