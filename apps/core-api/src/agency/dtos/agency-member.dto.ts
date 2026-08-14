import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { AGENCY_ROLES, Role } from 'src/roles/roles.constants';
import { InvitationStatus, RolesEntity } from 'src/roles/roles.entity';
import { AgencyPermission } from '../agency.permissions';

/**
 * `agency_owner` is deliberately not accepted on either DTO: ownership moves
 * through its own route, so a role edit can never quietly hand the agency away.
 */
const ASSIGNABLE_ROLES = AGENCY_ROLES.filter(
  (role) => role !== Role.AGENCY_OWNER,
);

export class InviteAgencyMemberDto {
  @IsString()
  @Length(3, 20)
  phone: string;

  @IsIn(ASSIGNABLE_ROLES, { message: 'نقش انتخاب‌شده معتبر نیست.' })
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

export function toAgencyMemberResponse(
  membership: RolesEntity,
  currentUserId: number,
): AgencyMemberResponse {
  return {
    id: membership.id,
    userId: membership.user.id,
    // `name` is a getter that yields undefined for a user with no first/last
    // name — an invitee who has never logged in, for one — so the panel falls
    // back to the phone rather than rendering a blank row.
    name: membership.user.name,
    phone: membership.user.phone,
    role: membership.role,
    status: membership.invitationStatus,
    isSelf: membership.user.id === currentUserId,
    joinedAt: membership.created_at,
  };
}
