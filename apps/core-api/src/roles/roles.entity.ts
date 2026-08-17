import {
  Check,
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import { Role } from './roles.constants';

export enum InvitationStatus {
  PENDING = 'pending',
  AWAITING_PROFILE_COMPLETION = 'awaiting_profile_completion',
  ACCEPTED = 'accepted',
}

/**
 * What a user is allowed to be — platform-wide, or inside one agency.
 *
 * The agency link is what makes this table carry team membership without a
 * second one: an agency member *is* a role row scoped to an agency, and a
 * pending invitation is that same row with `invitationStatus = PENDING`.
 */
@Entity()
@Check({
  name: 'roles_entity_scope_check',
  expression:
    "((role = ANY (ARRAY['agency_owner'::text, 'agency_member'::text])) AND (agency_id IS NOT NULL)) OR ((role = ANY (ARRAY['admin'::text, 'user'::text])) AND (agency_id IS NULL))",
})
/**
 * One role per user per agency. Postgres treats NULLs as distinct, so this
 * constrains agency rows without touching platform rows — a user still holds
 * both `user` and `admin`, which the bootstrap admin relies on.
 */
@Unique({ properties: ['user', 'agency'] })
export class RolesEntity extends BaseEntity {
  @Enum({ items: () => Role, default: Role.USER })
  role: Role;

  @Property({ nullable: true })
  description?: string;

  @ManyToOne(() => UserEntity)
  user: UserEntity;

  /**
   * The scope of this row: set for agency roles, null for platform roles. A
   * check constraint in the migration refuses the incoherent combinations
   * (`agency_owner` with no agency, `admin` with one) — see `isAgencyRole`.
   */
  @ManyToOne(() => AgencyEntity, { nullable: true })
  @Index()
  agency?: AgencyEntity;

  @Enum({ items: () => InvitationStatus, default: InvitationStatus.PENDING })
  invitationStatus: InvitationStatus = InvitationStatus.PENDING;
}
