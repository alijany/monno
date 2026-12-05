import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import parsePhoneNumberFromString from 'libphonenumber-js';
import { SmsTemplate } from 'src/libs/i18n/i18n.templates.sms';
import { SmsService } from 'src/sms/sms.service';
import { ManagedAccountService } from 'src/managed-account/managed-account.service';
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
     * Circular by nature and deliberately so: the notifier resolves an agency's
     * audience through this service, and this service reports membership events
     * through the notifier. Keeping both directions is what stops a second
     * definition of "who is a member" from appearing beside this one.
     */
    @Inject(forwardRef(() => AgencyNotifier))
    private readonly notifier: AgencyNotifier,
    /**
     * Only to ask whether this deployment has a phone channel at all — an
     * invitation to a number nobody can be reached on would create an account
     * its owner can never sign into. See {@link resolveInviteIdentity}.
     */
    private readonly sms: SmsService,
    /** Find-or-create of the invited account, shared with staff-side creation. */
    private readonly accounts: ManagedAccountService,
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
  createOwnership(
    agency: AgencyEntity,
    user: UserEntity | number,
  ): RolesEntity {
    const membership = this.roles.create({
      // An entity when staff named a manager who may not be flushed yet; an id
      // on self-signup, where the account is the caller's own.
      user:
        typeof user === 'number'
          ? this.em.getReference(UserEntity, user)
          : user,
      agency,
      role: Role.AGENCY_OWNER,
      invitationStatus: InvitationStatus.ACCEPTED,
    });

    this.em.persist(membership);
    return membership;
  }

  /**
   * Invite a colleague by phone number or email address (E4 §6, "team members
   * / invites").
   *
   * The row is created immediately and accepted at the invitee's next sign-in,
   * which is why no separate invitation table exists: the membership and the
   * invitation are the same fact at two points in its life. Signing in with the
   * invited identity *is* the acceptance, so there is no link and no token.
   */
  async invite(
    agency: AgencyEntity,
    dto: InviteAgencyMemberDto,
    actor: UserEntity,
  ): Promise<RolesEntity> {
    // Exactly one identity per invitation: two would mean two possible user
    // rows for one membership, and v1 does not link accounts.
    const identity = this.resolveInviteIdentity(dto);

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

    const user = await this.accounts.findOrCreate(identity, dto);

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
          ? 'This person is already a member of the agency.'
          : 'There is already an open invitation for this person.',
      );
    }

    const membership = this.roles.create({
      user,
      agency,
      role: dto.role,
      invitationStatus: InvitationStatus.PENDING,
      // The actor may themselves be email-identified, so fall through both
      // rather than inscribing `undefined` into the row.
      description: `Invited by ${actor.name ?? actor.phone ?? actor.email}`,
    });

    await this.em.persistAndFlush(membership);

    await this.notifier.notifyUser(user, NotificationEvent.AGENCY_INVITATION, {
      message: `You have been invited to the “${
        agency.name
      }” agency panel. Sign in with this ${
        identity.channel === 'phone' ? 'number' : 'email address'
      } to join.`,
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
   * Which identity this invitation is keyed on, normalised the way the login
   * path normalises it — an invitation stored in a different shape from the one
   * sign-in resolves is an invitation that never gets claimed.
   *
   * Exactly one of the two, because a membership points at one user row.
   */
  private resolveInviteIdentity(dto: InviteAgencyMemberDto): {
    channel: 'phone' | 'email';
    value: string;
  } {
    const rawPhone = dto.phone?.trim();
    const rawEmail = dto.email?.trim();

    if (!!rawPhone === !!rawEmail) {
      throw new CodedBadRequestException(
        'agency.invite.identity_required',
        'Provide either a phone number or an email address, not both.',
      );
    }

    if (rawPhone) {
      // Refused before the user row is created, not after: on a deployment
      // with no SMS the invited person could never receive a code, and an
      // email sign-in mints a *different* account (no linking — see
      // `AuthService.completeSignIn`), leaving the membership stranded on a
      // row nobody can reach.
      if (!this.sms.isEnabled) {
        throw new CodedBadRequestException(
          'agency.member.phone_invites_disabled',
          'Invitations by phone number are not available on this deployment. Invite by email address instead.',
        );
      }

      const phone = parsePhoneNumberFromString(rawPhone, 'IR');
      if (!phone?.isValid()) {
        throw new CodedBadRequestException(
          'auth.phone.invalid_format',
          'Phone number format is invalid.',
        );
      }
      return { channel: 'phone', value: phone.number };
    }

    // Lowercase and trim, and nothing else — the same rule `AuthService`
    // applies, and for the same reason: stripping plus-addressing would merge
    // two people who may not be the same person.
    return { channel: 'email', value: rawEmail!.toLowerCase() };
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

  /**
   * Staff naming who owns the agency: the handover after staff onboarded it
   * under their own account, a replacement for a manager who left, or the
   * first owner of an agency created without one.
   *
   * Unlike {@link transferOwnership}, the new owner need not be a member yet:
   * staff can name anyone, the same way they name a manager at creation, and
   * the account is claimed by signing in with its phone or email. The previous
   * owner is removed unless `keepPrevious` is set. Removing is the default
   * because a handover that silently leaves the old owner with access to leads
   * and bookings is the outcome this action exists to prevent.
   *
   * The user may be new and unflushed; everything is written in one flush,
   * which MikroORM runs in a single transaction.
   */
  async assignOwner(
    agency: AgencyEntity,
    user: UserEntity,
    keepPrevious: boolean,
    actor: UserEntity,
  ): Promise<{ previous: UserEntity | null }> {
    const current = await this.roles.findOne(
      { agency: agency.id, role: Role.AGENCY_OWNER },
      { populate: ['user'] },
    );

    if (current && user.id && current.user.id === user.id) {
      throw new CodedConflictException(
        'agency.member.already_owner',
        'This member is already the agency owner.',
      );
    }

    const existing = user.id
      ? await this.roles.findOne({
          user: user.id,
          agency: agency.id,
          role: { $in: [...AGENCY_ROLES] },
        })
      : null;

    // A new row is added unless the person already holds one; the previous
    // owner's row is freed unless they are kept.
    if (!existing) {
      const count = await this.roles.count({
        agency: agency.id,
        role: { $in: [...AGENCY_ROLES] },
      });
      const freed = current && !keepPrevious ? 1 : 0;
      if (count + 1 - freed > AGENCY_MEMBER_LIMIT) {
        throw new CodedConflictException(
          'agency.member.limit_reached',
          `An agency can have at most ${AGENCY_MEMBER_LIMIT} members.`,
          { limit: AGENCY_MEMBER_LIMIT },
        );
      }
    }

    if (current) {
      if (keepPrevious) current.role = Role.AGENCY_MEMBER;
      else this.em.remove(current);
    }

    if (existing) {
      // A member or an open invitation becomes the owner. Accepted now, as at
      // staff-side creation: signing in with the identity is the only way in.
      existing.role = Role.AGENCY_OWNER;
      existing.invitationStatus = InvitationStatus.ACCEPTED;
    } else {
      this.createOwnership(agency, user);
    }

    await this.em.flush();

    const previous = current?.user ?? null;
    this.logger.log(
      `Agency ${agency.id}: owner set to user ${user.id} by staff user ${
        actor.id
      }${
        previous
          ? `; previous owner user ${previous.id} ${
              keepPrevious ? 'kept as member' : 'removed'
            }`
          : ''
      }`,
    );

    await this.notifier.notifyUser(
      user,
      NotificationEvent.AGENCY_OWNERSHIP_TRANSFERRED,
      {
        message: `Ownership of the “${agency.name}” agency has been transferred to you.`,
        link: '/dashboard',
        escalate: true,
        sms: {
          template: SmsTemplate.AGENCY_OWNERSHIP_TRANSFERRED,
          params: { agencyName: agency.name },
        },
        metadata: { agencyId: agency.id, agencyName: agency.name },
      },
    );

    return { previous };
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
