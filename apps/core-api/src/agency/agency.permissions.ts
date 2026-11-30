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
  /** Public comment replies/deletes and later manual inbox sends. */
  ENGAGEMENT_WRITE = 'engagement:write',
  /** Capture, edit, record responses on and reassign the agency's leads. */
  LEAD_WRITE = 'lead:write',
  /** Request, update or withdraw interest in a future Instagram capability. */
  FEATURE_INTEREST_WRITE = 'feature-interest:write',
  /**
   * Open a tour to sales partners, change its commission or close it (E10-2).
   * Owner-only: opening commits the agency to commercial terms and a
   * cancellation policy.
   */
  PARTNER_OFFER_WRITE = 'partner-offer:write',
  /** Confirm a traveler's booking at a final price, or decline it (E10-7). */
  BOOKING_WRITE = 'booking:write',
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
    AgencyPermission.ENGAGEMENT_WRITE,
    AgencyPermission.LEAD_WRITE,
    AgencyPermission.BOOKING_WRITE,
    AgencyPermission.FEATURE_INTEREST_WRITE,
  ],
};

export const permissionsForRole = (role: Role): readonly AgencyPermission[] =>
  AGENCY_ROLE_PERMISSIONS[role] ?? [];

/**
 * The capabilities that survive a suspension (docs/engine/e4-agency-shell.md
 * §2.10). A suspended agency keeps authentication and read-only panel access,
 * so it can be told what happened and how to recover; everything that *changes*
 * something is refused.
 *
 * Stated as an allow-list rather than a block-list on purpose: a capability
 * added later and forgotten here is refused while suspended, which is the safe
 * direction for a stop. The unsafe direction — a new write act silently
 * exempted — is the failure this list cannot have.
 */
export const SUSPENSION_SAFE_PERMISSIONS: readonly AgencyPermission[] = [
  AgencyPermission.AGENCY_READ,
  AgencyPermission.MEMBER_READ,
];

/** Whether a route asking for these capabilities may run while suspended. */
export const isSuspensionSafe = (
  permissions: readonly AgencyPermission[],
): boolean =>
  permissions.every((permission) =>
    SUSPENSION_SAFE_PERMISSIONS.includes(permission),
  );
