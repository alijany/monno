import { Role } from "@/components/auth/auth.constants.roles";

export enum InvitationStatus {
  PENDING = 'pending',
  AWAITING_PROFILE_COMPLETION = 'awaiting_profile_completion',
  ACCEPTED = 'accepted',
}

export type PlatformRole = Role.ADMIN | Role.USER;

export interface PlatformAccess {
  id: number;
  role: PlatformRole;
  status: InvitationStatus;
  grantedAt: string;
}

export interface AgencyMembership {
  id: number;
  agencyId: number;
  agencyName: string;
  role: Role.AGENCY_OWNER | Role.AGENCY_MEMBER;
  status: InvitationStatus;
}

export interface User {
  id: number;
  isSelf: boolean;
  name?: string;
  /** Either identity may be the only one an account has; never assume a phone. */
  phone?: string;
  email?: string;
  createdAt: string;
  platformRoles: PlatformAccess[];
  agencyMemberships: AgencyMembership[];
}

export type GetUsersResponse = {
  items: User[];
  meta: {
    page: number;
    limit: number;
    total: number;
    pageCount: number;
  };
};


export interface AddUserDto {
  // name?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  role?: Role;
}

export interface UserFilterDto {
  page?: number;
  limit?: number;
  search?: string;
  role?: PlatformRole;
  status?: InvitationStatus;
}
