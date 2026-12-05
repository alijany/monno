import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs';
import { Injectable, Logger } from '@nestjs/common';
import parsePhoneNumberFromString from 'libphonenumber-js';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedForbiddenException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { Role } from 'src/roles/roles.constants';
import { InvitationStatus, RolesEntity } from 'src/roles/roles.entity';
import { SmsService } from 'src/sms/sms.service';
import { UserEntity } from 'src/user/user.entity';
import {
  ManagedAccountDto,
  UpdateManagedAccountDto,
} from './dtos/managed-account.dto';

export interface AccountIdentity {
  channel: 'phone' | 'email';
  value: string;
}

/**
 * Accounts staff manage on someone's behalf: the manager named when an agency
 * or a sales partner is created from the dashboard, and corrections to that
 * person's contact details afterwards.
 *
 * Identities are stored in the shape sign-in resolves them — phone as E.164
 * (Iran as the default region), email lowercased and trimmed — because an
 * account stored any other way is one its owner can never sign into.
 *
 * Extraction candidate: nothing here is specific to this product.
 */
@Injectable()
export class ManagedAccountService {
  private readonly logger = new Logger(ManagedAccountService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly users: EntityRepository<UserEntity>,
    @InjectRepository(RolesEntity)
    private readonly roles: EntityRepository<RolesEntity>,
    /** Only to ask whether this deployment can send a sign-in code by SMS. */
    private readonly sms: SmsService,
  ) {}

  private get em() {
    return this.users.getEntityManager();
  }

  /**
   * The account a create form named: an existing one by id, or a person by
   * phone or email. Persisted but not flushed, so the caller writes it in the
   * same flush as the row it will own — a manager of nothing is never left
   * behind.
   */
  async resolve(dto: ManagedAccountDto): Promise<UserEntity> {
    if (dto.userId !== undefined) {
      if (dto.phone || dto.email) {
        throw new CodedBadRequestException(
          'account.identity_conflict',
          'Choose an existing user or enter a new person, not both.',
        );
      }

      const user = await this.users.findOne({ id: dto.userId });
      if (!user) {
        throw new CodedNotFoundException('user.not_found', 'User not found');
      }
      return user;
    }

    return this.findOrCreate(this.identityOf(dto), dto);
  }

  /**
   * The account behind an identity, created if nobody has it yet. Persisted,
   * not flushed. A created account is claimed by whoever signs in with that
   * identity — which is how every account here is claimed — and carries no
   * `emailVerifiedAt` until that happens.
   */
  async findOrCreate(
    identity: AccountIdentity,
    names: { firstName?: string; lastName?: string },
  ): Promise<UserEntity> {
    const existing = await this.users.findOne(
      identity.channel === 'phone'
        ? { phone: identity.value }
        : { email: identity.value },
    );
    if (existing) return existing;

    const user = this.users.create({
      ...(identity.channel === 'phone'
        ? { phone: identity.value }
        : { email: identity.value }),
      firstName: names.firstName?.trim() || undefined,
      lastName: names.lastName?.trim() || undefined,
    });
    this.em.persist(user);
    // The platform role sign-up grants. Sign-in only adds it to an account it
    // creates, so an account created here would otherwise hold nothing but
    // the membership — and the panel treats a user with no platform role as
    // signed out. Accepted now for the same reason sign-up's is: the only way
    // into this account is proving the identity at OTP.
    this.em.persist(
      this.roles.create({
        user,
        role: Role.USER,
        invitationStatus: InvitationStatus.ACCEPTED,
      }),
    );
    return user;
  }

  /**
   * Correct a manager's name, phone or email. Changes the *account*, so it
   * reaches everything that person signs into — which is the point: a manager
   * whose number changed must sign in with the new one.
   */
  async updateContact(
    userId: number,
    dto: UpdateManagedAccountDto,
    actor: UserEntity,
  ): Promise<UserEntity> {
    const user = await this.users.findOne({ id: userId });
    if (!user) {
      throw new CodedNotFoundException('user.not_found', 'User not found');
    }

    // Staff who onboard an agency under their own account are its manager until
    // they hand it over. Typing the agency's address into this form would then
    // rename the *staff* account — giving whoever owns that address a staff
    // sign-in and locking the staff member out. A manager change is the handover.
    if (await this.isStaff(user.id)) {
      throw new CodedForbiddenException(
        'account.staff_not_editable',
        'This manager is a staff account and cannot be edited here. Change the manager instead.',
      );
    }

    const phone =
      dto.phone === undefined
        ? user.phone
        : dto.phone
        ? this.normalizePhone(dto.phone)
        : undefined;
    const email =
      dto.email === undefined
        ? user.email
        : dto.email
        ? dto.email.toLowerCase()
        : undefined;

    if (!phone && !email) {
      throw new CodedBadRequestException(
        'account.identity_required',
        'Keep a phone number or an email address so this person can sign in.',
      );
    }

    if (phone && phone !== user.phone) {
      const holder = await this.users.findOne({ phone, id: { $ne: user.id } });
      if (holder) {
        throw new CodedConflictException(
          'account.phone_taken',
          'Another account already uses this phone number.',
        );
      }
    }
    if (email && email !== user.email) {
      const holder = await this.users.findOne({ email, id: { $ne: user.id } });
      if (holder) {
        throw new CodedConflictException(
          'account.email_taken',
          'Another account already uses this email address.',
        );
      }
      // A typed address is unproven until its owner signs in with it.
      user.emailVerifiedAt = undefined;
    }

    if (dto.firstName !== undefined)
      user.firstName = dto.firstName || undefined;
    if (dto.lastName !== undefined) user.lastName = dto.lastName || undefined;
    user.phone = phone;
    user.email = email;

    await this.em.flush();
    this.logger.log(
      `User ${user.id} contact details edited by user ${actor.id}`,
    );
    return user;
  }

  /** Whether this account holds a platform admin role. */
  async isStaff(userId: number): Promise<boolean> {
    const count = await this.roles.count({
      user: userId,
      agency: null,
      role: Role.ADMIN,
      invitationStatus: InvitationStatus.ACCEPTED,
    });
    return count > 0;
  }

  /**
   * Exactly one of the two, normalised the way sign-in normalises it. A phone
   * is refused on a deployment with no SMS: its owner could never receive a
   * code, and an email sign-in creates a *different* account (no linking).
   */
  identityOf(dto: { phone?: string; email?: string }): AccountIdentity {
    const rawPhone = dto.phone?.trim();
    const rawEmail = dto.email?.trim();

    if (!!rawPhone === !!rawEmail) {
      throw new CodedBadRequestException(
        'account.identity_required',
        'Provide either a phone number or an email address, not both.',
      );
    }

    if (rawPhone) {
      if (!this.sms.isEnabled) {
        throw new CodedBadRequestException(
          'account.phone_disabled',
          'Phone sign-in is not available on this deployment. Use an email address instead.',
        );
      }
      return { channel: 'phone', value: this.normalizePhone(rawPhone) };
    }

    // Lowercase and trim, and nothing else — the rule `AuthService` applies.
    return { channel: 'email', value: rawEmail!.toLowerCase() };
  }

  private normalizePhone(raw: string): string {
    const phone = parsePhoneNumberFromString(raw, 'IR');
    if (!phone?.isValid()) {
      throw new CodedBadRequestException(
        'auth.phone.invalid_format',
        'Phone number format is invalid.',
      );
    }
    return phone.number;
  }
}
