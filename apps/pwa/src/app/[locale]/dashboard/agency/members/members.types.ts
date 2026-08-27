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
  email?: string;
  role: AgencyRole;
  status: MemberStatus;
  isSelf: boolean;
  joinedAt: string;
}

export interface AgencyMembersResponse {
  items: AgencyMember[];
  total: number;
}

/**
 * One identity or the other, never both: the API refuses an invitation that
 * names two, because two identifiers mean two possible accounts for one
 * membership.
 */
export type InviteMemberPayload = { role: AgencyRole } & (
  | { phone: string; email?: never }
  | { email: string; phone?: never }
);

export const isPending = (member: AgencyMember) => member.status !== 'accepted';

/**
 * Who a row is, before they have signed in and gained a name: whichever
 * identity they were invited by.
 */
export const memberIdentity = (member: AgencyMember) =>
  member.phone ?? member.email;
