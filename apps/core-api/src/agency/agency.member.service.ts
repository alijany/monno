import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import parsePhoneNumberFromString from 'libphonenumber-js';
import { SmsTemplate } from 'src/libs/i18n/i18n.templates.sms';
import { NotificationEvent } from 'src/notification/notification.constants';
import { AGENCY_ROLES, isAgencyRole, Role } from 'src/roles/roles.constants';
import { InvitationStatus, RolesEntity } from 'src/roles/roles.entity';
import { UserEntity } from 'src/user/user.entity';
import { AgencyEntity } from './agency.entity';
import { AGENCY_MEMBER_LIMIT } from './agency.constants';
import { AgencyNotifier } from './agency.notifier';
import { InviteAgencyMemberDto } from './dtos/agency-member.dto';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedForbiddenException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

/**
 * Agency membership: who may act for an agency, and in what capacity.
 *
 * A membership is a `RolesEntity` row scoped to an agency — there is no
 * separate table — and a pending invitation is that same row with
 * `invitationStatus = PENDING`. Only accepted rows grant anything, which is
 * what lets an invitation exist before its recipient ever logs in.
 */
@Injectable()
export class AgencyMemberService {
  private readonly logger = new Logger(AgencyMemberService.name);

  constructor(
    @InjectRepository(RolesEntity)
    private readonly roles: EntityRepository<RolesEntity>,
    /**
     * Registered in this module's `forFeature` rather than importing UserModule:
     * inviting needs to find-or-create one user by phone, and a repository is
     * all that takes — the same call `AgencyService` makes for tours and
     * Instagram accounts.
     */
    @InjectRepository(UserEntity)
    private readonly users: EntityRepository<UserEntity>,
    /**
     * Circular by nature and deliberately so: the notifier resolves an agency's
     * audience through this service, and this service reports membership events
     * through the notifier. Keeping both directions is what stops a second
     * definition of "who is a member" from appearing beside this one.
     */
    @Inject(forwardRef(() => AgencyNotifier))
    private readonly notifier: AgencyNotifier,
  ) {}

  private get em() {
    return this.roles.getEntityManager();
  }

  // --- reads ---

  /**
   * The agencies this user may act for, as their membership rows with the
   * agency populated. Accepted only: an unaccepted invitation grants nothing.
   */
  activeMemberships(userId: number): Promise<RolesEntity[]> {
    return this.roles.find(
      {
        user: userId,
        role: { $in: [...AGENCY_ROLES] },
        invitationStatus: InvitationStatus.ACCEPTED,
      },
      { populate: ['agency'], orderBy: { created_at: 'ASC' } },
    );
  }

  /**
   * The same memberships, ordered for a chooser: by agency name, so the panel's
   * list does not reshuffle between loads the way creation order would once a
   * membership is added or removed.
   *
   * Sorted in memory rather than in SQL because a user holds a handful of
   * memberships at most, and Persian names collate correctly here.
   */
  async listMyMemberships(userId: number): Promise<RolesEntity[]> {
    const memberships = await this.activeMemberships(userId);

    return memberships.sort((a, b) =>
      a.agency.name.localeCompare(b.agency.name, 'fa'),
    );
  }

  /** What this user is inside one agency, or null if they are not a member. */
  async getUserRole(userId: number, agencyId: number): Promise<Role | null> {
    const membership = await this.roles.findOne({
      user: userId,
      agency: agencyId,
      invitationStatus: InvitationStatus.ACCEPTED,
    });

    return membership?.role ?? null;
  }

  /** The agency's owner. Null for the E1 crawl rows, which have no account. */
  async findOwner(agencyId: number): Promise<UserEntity | null> {
    const membership = await this.roles.findOne(
      {
        agency: agencyId,
        role: Role.AGENCY_OWNER,
        invitationStatus: InvitationStatus.ACCEPTED,
      },
      { populate: ['user'] },
    );

    return membership?.user ?? null;
  }

  /**
   * Owners for many agencies in one query — the admin review queue asks for
   * every row at once, and the point of `listForReview` is that it does not
   * fan out into an N+1.
   */
  async findOwners(agencyIds: number[]): Promise<Map<number, UserEntity>> {
    if (!agencyIds.length) return new Map();

    const memberships = await this.roles.find(
      {
        agency: { $in: agencyIds },
        role: Role.AGENCY_OWNER,
        invitationStatus: InvitationStatus.ACCEPTED,
      },
      { populate: ['user'] },
    );

    return new Map(
      memberships.map((membership) => [membership.agency.id, membership.user]),
    );
  }

  /** Everyone attached to this agency, invitations included, oldest first. */
  listMembers(agencyId: number): Promise<RolesEntity[]> {
    return this.roles.find(
      { agency: agencyId, role: { $in: [...AGENCY_ROLES] } },
      { populate: ['user'], orderBy: { created_at: 'ASC' } },
    );
  }

  // --- writes ---

  /**
   * The signup step: the account that registers an agency owns it. Persisted
   * with the agency in one flush by the caller, so a half-created agency with
   * nobody able to reach it cannot exist.
   */
  createOwnership(agency: AgencyEntity, userId: number): RolesEntity {
    const membership = this.roles.create({
      user: this.em.getReference(UserEntity, userId),
      agency,
      role: Role.AGENCY_OWNER,
      invitationStatus: InvitationStatus.ACCEPTED,
    });

    this.em.persist(membership);
    return membership;
  }

  /**
   * Invite a colleague by phone number (E4 §6, "team members / invites").
   *
   * The row is created immediately and accepted at the invitee's next OTP
   * login, which is why no separate invitation table exists: the membership and
   * the invitation are the same fact at two points in its life.
   */
  async invite(
    agency: AgencyEntity,
    dto: InviteAgencyMemberDto,
    actor: UserEntity,
  ): Promise<RolesEntity> {
    // The same normalization the login path uses. An invitation keyed on a
    // differently-formatted number is one that never resolves to its user.
    const phone = parsePhoneNumberFromString(dto.phone, 'IR');
    if (!phone?.isValid()) {
      throw new CodedBadRequestException(
        'auth.phone.invalid_format',
        'Phone number format is invalid.',
      );
    }

    if (!isAgencyRole(dto.role)) {
      throw new CodedBadRequestException(
        'agency.member.invalid_role',
        'The selected role is not valid for a membership.',
      );
    }

    // Ownership moves by transfer, never by invitation — otherwise an agency
    // could quietly acquire a second owner and §"one owner" stops holding.
    if (dto.role === Role.AGENCY_OWNER) {
      throw new CodedBadRequestException(
        'agency.member.owner_by_transfer_only',
        'Use ownership transfer to hand over ownership.',
      );
    }

    const existingCount = await this.roles.count({
      agency: agency.id,
      role: { $in: [...AGENCY_ROLES] },
    });
    if (existingCount >= AGENCY_MEMBER_LIMIT) {
      throw new CodedConflictException(
        'agency.member.limit_reached',
        `An agency can have at most ${AGENCY_MEMBER_LIMIT} members.`,
        { limit: AGENCY_MEMBER_LIMIT },
      );
    }

    let user = await this.users.findOne({ phone: phone.number });
    if (!user) {
      // Same call `UserService.inviteUserByRole` makes: the account has to exist
      // for the row to point at, and it is claimed by whoever logs in with that
      // number — which is exactly how every account here is claimed.
      user = this.users.create({
        phone: phone.number,
        firstName: dto.firstName,
        lastName: dto.lastName,
      });
      this.em.persist(user);
    }

    const existing = await this.roles.findOne({
      user: user.id,
      agency: agency.id,
    });
    if (existing) {
      const accepted = existing.invitationStatus === InvitationStatus.ACCEPTED;
      throw new CodedConflictException(
        accepted
          ? 'agency.member.already_member'
          : 'agency.member.invitation_pending',
        accepted
          ? 'This number is already a member of the agency.'
          : 'There is already an open invitation for this number.',
      );
    }

    const membership = this.roles.create({
      user,
      agency,
      role: dto.role,
      invitationStatus: InvitationStatus.PENDING,
      description: `Invited by ${actor.name ?? actor.phone}`,
    });

    await this.em.persistAndFlush(membership);

    await this.notifier.notifyUser(user, NotificationEvent.AGENCY_INVITATION, {
      message: `You have been invited to the “${agency.name}” agency panel. Sign in with this number to join.`,
      link: '/dashboard',
      escalate: true,
      sms: {
        template: SmsTemplate.AGENCY_INVITATION,
        params: { agencyName: agency.name },
      },
      metadata: {
        agencyId: agency.id,
        role: dto.role,
        agencyName: agency.name,
      },
    });

    this.logger.log(
      `Agency ${agency.id}: invited user ${user.id} as ${dto.role} by user ${actor.id}`,
    );

    return membership;
  }

  /**
   * Accept every open invitation this user holds. Called at OTP verification —
   * logging in with the invited number *is* the acceptance, the same trust
   * model the login itself runs on.
   *
   * Returns the accepted rows so the caller can log or report them; an empty
   * array is the normal case.
   */
  async acceptPendingInvitations(userId: number): Promise<RolesEntity[]> {
    const pending = await this.roles.find({
      user: userId,
      role: { $in: [...AGENCY_ROLES] },
      invitationStatus: {
        $in: [
          InvitationStatus.PENDING,
          InvitationStatus.AWAITING_PROFILE_COMPLETION,
        ],
      },
    });

    if (!pending.length) return [];

    for (const membership of pending) {
      membership.invitationStatus = InvitationStatus.ACCEPTED;
    }
    await this.em.flush();

    this.logger.log(
      `User ${userId} accepted ${pending.length} agency invitation(s).`,
    );

    return pending;
  }

  /** Remove a member. The owner is refused — they transfer first. */
  async remove(agency: AgencyEntity, membershipId: number): Promise<void> {
    const membership = await this.getMembershipOrThrow(agency.id, membershipId);

    if (membership.role === Role.AGENCY_OWNER) {
      throw new CodedForbiddenException(
        'agency.member.owner_not_removable',
        'The agency owner cannot be removed. Transfer ownership first.',
      );
    }

    await this.em.removeAndFlush(membership);
  }

  /** Leave the agency yourself. Same rule for the owner, same reason. */
  async leave(agency: AgencyEntity, userId: number): Promise<void> {
    const membership = await this.roles.findOne({
      agency: agency.id,
      user: userId,
      role: { $in: [...AGENCY_ROLES] },
    });

    if (!membership) {
      throw new CodedNotFoundException(
        'agency.member.not_member',
        'You are not a member of this agency.',
      );
    }

    if (membership.role === Role.AGENCY_OWNER) {
      throw new CodedForbiddenException(
        'agency.member.owner_cannot_leave',
        'The agency owner cannot leave. Transfer ownership first.',
      );
    }

    await this.em.removeAndFlush(membership);
  }

  /**
   * Hand the agency to another member. One transaction, two rows: with no
   * `owner` column beside them there is nothing else to keep in step, which is
   * the whole reason that column is gone.
   */
  async transferOwnership(
    agency: AgencyEntity,
    membershipId: number,
    actor: UserEntity,
  ): Promise<RolesEntity> {
    const target = await this.getMembershipOrThrow(agency.id, membershipId);

    if (target.invitationStatus !== InvitationStatus.ACCEPTED) {
      throw new CodedConflictException(
        'agency.member.invitation_not_accepted',
        'This member has not accepted the invitation yet and cannot become the owner.',
      );
    }

    if (target.role === Role.AGENCY_OWNER) {
      throw new CodedConflictException(
        'agency.member.already_owner',
        'This member is already the agency owner.',
      );
    }

    const current = await this.roles.findOne({
      agency: agency.id,
      role: Role.AGENCY_OWNER,
    });

    await this.em.transactional(async (em) => {
      if (current) current.role = Role.AGENCY_MEMBER;
      target.role = Role.AGENCY_OWNER;
      await em.flush();
    });

    await this.notifier.notifyUser(
      target.user,
      NotificationEvent.AGENCY_OWNERSHIP_TRANSFERRED,
      {
        message: `Ownership of the “${agency.name}” agency has been transferred to you.`,
        link: '/dashboard/agency/members',
        escalate: true,
        sms: {
          template: SmsTemplate.AGENCY_OWNERSHIP_TRANSFERRED,
          params: { agencyName: agency.name },
        },
        metadata: { agencyId: agency.id, agencyName: agency.name },
      },
    );

    this.logger.log(
      `Agency ${agency.id}: ownership -> user ${target.user.id} by user ${actor.id}`,
    );

    return target;
  }

  private async getMembershipOrThrow(
    agencyId: number,
    membershipId: number,
  ): Promise<RolesEntity> {
    const membership = await this.roles.findOne(
      { id: membershipId, agency: agencyId, role: { $in: [...AGENCY_ROLES] } },
      { populate: ['user'] },
    );

    // Filtered by agency, so another agency's membership id reads as "not
    // found" — which is both the safe answer and the honest one.
    if (!membership) {
      throw new CodedNotFoundException(
        'agency.member.not_found',
        'That member was not found in this agency.',
      );
    }

    return membership;
  }
}
