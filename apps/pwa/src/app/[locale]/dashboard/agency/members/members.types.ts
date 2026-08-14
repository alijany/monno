/**
 * Agency roles, as the API names them. Platform roles (`admin`, `user`) never
 * appear here — an agency's team is scoped to that agency.
 */
export type AgencyRole = 'agency_owner' | 'agency_member';

/** A membership that has not been claimed yet is an invitation, not access. */
export type MemberStatus =
  | 'pending'
  | 'awaiting_profile_completion'
  | 'accepted';

export interface AgencyMember {
  /** The membership row — what the manage endpoints address. */
  id: number;
  userId: number;
  name?: string;
  phone?: string;
  role: AgencyRole;
  status: MemberStatus;
  isSelf: boolean;
  joinedAt: string;
}

export interface AgencyMembersResponse {
  items: AgencyMember[];
  total: number;
}

export interface InviteMemberPayload {
  phone: string;
  role: AgencyRole;
}

export const isPending = (member: AgencyMember) => member.status !== 'accepted';
