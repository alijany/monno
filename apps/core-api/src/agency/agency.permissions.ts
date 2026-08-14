import { Role } from 'src/roles/roles.constants';

/**
 * What a caller may *do* inside an agency, named per act rather than per rank.
 *
 * Routes ask for a capability, never for a role: "may this caller publish?" is
 * the question a handler actually has, and a numeric hierarchy can only answer
 * "is this caller senior enough?" — which stops being the same question the
 * first time a role is more trusted in one dimension and less in another.
 */
export enum AgencyPermission {
  AGENCY_READ = 'agency:read',
  /** Identity: name, phone, licence number. */
  AGENCY_UPDATE = 'agency:update',
  /** The website address and its crawl consent. */
  CHANNEL_MANAGE = 'channel:manage',
  INSTAGRAM_CONNECT = 'instagram:connect',
  TOUR_WRITE = 'tour:write',
  /** Compose, schedule, edit, cancel and publish posts. */
  POST_WRITE = 'post:write',
  MEMBER_READ = 'member:read',
  /** Invite, change a role, remove, transfer ownership. */
  MEMBER_MANAGE = 'member:manage',
}

/**
 * The whole role model. Adding a role is one enum value in `Role` plus one
 * entry here; adding a capability is one enum value above plus one line per
 * role that gets it.
 *
 * The line a member cannot cross is the one E4 already draws with its separate
 * doors: identity, website consent, the Instagram connection and who else has
 * access are the acts that change what the agency *is*. Everything a member is
 * brought in to do — write tours, run the calendar — sits on the other side.
 */
export const AGENCY_ROLE_PERMISSIONS: Partial<
  Record<Role, readonly AgencyPermission[]>
> = {
  [Role.AGENCY_OWNER]: Object.values(AgencyPermission),
  [Role.AGENCY_MEMBER]: [
    AgencyPermission.AGENCY_READ,
    AgencyPermission.MEMBER_READ,
    AgencyPermission.TOUR_WRITE,
    AgencyPermission.POST_WRITE,
  ],
};

export const permissionsForRole = (role: Role): readonly AgencyPermission[] =>
  AGENCY_ROLE_PERMISSIONS[role] ?? [];
