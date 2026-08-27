import {
  IsEmail,
  IsIn,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Length,
} from 'class-validator';
import { AGENCY_ROLES, Role } from 'src/roles/roles.constants';
import { InvitationStatus, RolesEntity } from 'src/roles/roles.entity';
import { AgencyStatus } from '../agency.constants';
import { AgencyPermission } from '../agency.permissions';

/**
 * `agency_owner` is deliberately not accepted on either DTO: ownership moves
 * through its own route, so a role edit can never quietly hand the agency away.
 */
const ASSIGNABLE_ROLES = AGENCY_ROLES.filter(
  (role) => role !== Role.AGENCY_OWNER,
);

export class InviteAgencyMemberDto {
  /**
   * A phone number **or** an email address, never both: two identifiers would
   * mean two possible user rows for one invitation, and v1 does not link
   * accounts. The either/or itself is enforced in the service, where the rest
   * of this route's refusals are already coded.
   */
  @IsString()
  @IsOptional()
  @IsPhoneNumber(null)
  @Length(3, 20)
  phone?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsIn(ASSIGNABLE_ROLES)
  role: Role;

  /** Optional courtesy: the panel can show a name before the invitee logs in. */
  @IsString()
  @IsOptional()
  @Length(1, 100)
  firstName?: string;

  @IsString()
  @IsOptional()
  @Length(1, 100)
  lastName?: string;
}

export interface AgencyMemberResponse {
  /** The membership row, which is what the manage routes address. */
  id: number;
  userId: number;
  name?: string;
  phone?: string;
  /** The other identity an invitee can be reached by; see the DTO above. */
  email?: string;
  role: Role;
  status: InvitationStatus;
  /** So the panel can refuse to let someone remove themselves by surprise. */
  isSelf: boolean;
  joinedAt: Date;
}

/** What the caller is inside this agency, and what that lets them do. */
export interface MyMembershipResponse {
  role: Role;
  permissions: AgencyPermission[];
}

/**
 * One agency the caller may act for, as the chooser has to render it: a name to
 * show, the id to send back as `X-Agency-Id`, and the status so a suspended
 * agency is marked rather than silently offered.
 *
 * Whitelisted for the same reason `MyAgencyResponse` is — `notes` and the
 * status trail are our internal record about the agency, not theirs.
 */
export interface AgencyMembershipResponse {
  agencyId: number;
  name: string;
  status: AgencyStatus;
  /** The caller's role in *this* agency: `agency_owner` or `agency_member`. */
  role: Role;
}

export function toAgencyMemberResponse(
  membership: RolesEntity,
  currentUserId: number,
): AgencyMemberResponse {
  return {
    id: membership.id,
    userId: membership.user.id,
    // `name` is a getter that yields undefined for a user with no first/last
    // name — an invitee who has never logged in, for one — so the panel falls
    // back to whichever identity they were invited by rather than rendering a
    // blank row.
    name: membership.user.name,
    phone: membership.user.phone,
    email: membership.user.email,
    role: membership.role,
    status: membership.invitationStatus,
    isSelf: membership.user.id === currentUserId,
    joinedAt: membership.created_at,
  };
}

/**
 * The membership row's agency is guaranteed present here: only agency roles are
 * queried, and `roles_entity_scope_check` refuses one without an agency.
 */
export function toAgencyMembershipResponse(
  membership: RolesEntity,
): AgencyMembershipResponse {
  return {
    agencyId: membership.agency.id,
    name: membership.agency.name,
    status: membership.agency.status,
    role: membership.role,
  };
}
