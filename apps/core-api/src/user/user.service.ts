import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import parsePhoneNumberFromString from 'libphonenumber-js';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { isAgencyRole, Role } from 'src/roles/roles.constants';
import { InvitationStatus, RolesEntity } from 'src/roles/roles.entity';
import { RolesService } from 'src/roles/roles.service';
import { InviteUserDto } from './dtos/invitation.dto';
import { UpdateProfileDto } from './dtos/update-profile.dto';
import { UserEntity } from './user.entity';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedForbiddenException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

@Injectable()
export class UserService extends BaseRepositoryService<UserEntity> {
  constructor(
    @InjectRepository(UserEntity)
    protected repository: EntityRepository<UserEntity>,
    private rolesService: RolesService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super(repository);
  }

  async assignRole(userId: number, roleId: number): Promise<UserEntity> {
    const user = await this.findOne({ id: userId });
    const role = await this.rolesService.findOne({ id: roleId });

    if (!user || !role) {
      throw new Error('User or Role not found');
    }

    user.roles.add(role);
    await this.persistAndFlush(user);
    return user;
  }

  async updateUserInvitationStatus(roleId: number, status: InvitationStatus) {
    const role = await this.rolesService.findOne({
      id: roleId,
    });

    if (!role) {
      throw new CodedNotFoundException('user.role.not_found', 'Role not found');
    }

    role.invitationStatus = status;
    await this.rolesService.persistAndFlush(role);

    return { success: true };
  }

  async inviteUserByRole(dto: InviteUserDto): Promise<RolesEntity> {
    if (!!dto.phone === !!dto.email) {
      throw new CodedBadRequestException(
        'user.identity.required',
        'Provide exactly one phone number or email address.',
      );
    }
    const validatedPhone = dto.phone
      ? parsePhoneNumberFromString(dto.phone, 'IR')
      : undefined;
    if (dto.phone && !validatedPhone?.isValid()) {
      throw new CodedBadRequestException(
        'auth.phone.invalid_format',
        'Phone number format is invalid.',
      );
    }
    const identity = validatedPhone
      ? { phone: validatedPhone.number }
      : { email: dto.email!.trim().toLowerCase() };
    let user = await this.findOne(identity, { populate: ['roles'] as never });

    const finalRole = dto.role ?? Role.USER;

    // This door grants platform roles only. Agency membership is invited from
    // `/agencies/me/members`, which knows which agency the row belongs to — and
    // a scoped role with no agency is refused by the database anyway.
    if (isAgencyRole(finalRole)) {
      throw new CodedBadRequestException(
        'user.role.agency_via_members',
        'Agency membership is managed from the “Agency members” section.',
      );
    }

    // A platform role the user already holds is not something to grant twice.
    // A legacy pending row is activated in place: platform access is granted
    // by an administrator and possession of the identity is proven at sign-in,
    // so there is no second invitation-acceptance step.
    if (user) {
      const existingRole = user.roles
        .getItems()
        .find((role) => !role.agency && role.role === finalRole);
      if (existingRole) {
        if (existingRole.invitationStatus !== InvitationStatus.ACCEPTED) {
          existingRole.invitationStatus = InvitationStatus.ACCEPTED;
          await this.rolesService.persistAndFlush(existingRole);
          return existingRole;
        }
        throw new CodedConflictException(
          'user.role.already_granted',
          'This access is already active.',
        );
      }
    }

    // If user doesn't exist, create a new one
    if (!user) {
      user = await this.create({
        ...identity,
        firstName: dto.firstName,
        lastName: dto.lastName,
      });
    }

    const newRole = await this.rolesService.create({
      user,
      role: finalRole,
      invitationStatus: InvitationStatus.ACCEPTED,
    });

    return newRole;
  }

  async removePlatformRole(roleId: number, actorId: number): Promise<void> {
    const role = await this.rolesService.findOne(
      { id: roleId, agency: null },
      { populate: ['user'] as never },
    );

    if (!role || isAgencyRole(role.role)) {
      throw new CodedNotFoundException(
        'user.role.not_found',
        'Platform access not found.',
      );
    }

    if (role.role === Role.ADMIN) {
      if (role.user.id === actorId) {
        throw new CodedForbiddenException(
          'user.role.self_admin_removal',
          'To prevent an accidental lockout, an admin cannot remove their own admin access.',
        );
      }

      if (role.invitationStatus === InvitationStatus.ACCEPTED) {
        const activeAdminCount = await this.rolesService.count({
          agency: null,
          role: Role.ADMIN,
          invitationStatus: InvitationStatus.ACCEPTED,
        });
        if (activeAdminCount <= 1) {
          throw new CodedConflictException(
            'user.role.last_admin',
            'The last active admin cannot be removed.',
          );
        }
      }
    }

    await this.rolesService.remove(role);
  }

  async acceptInvitation(userId: number, roleId: number) {
    const role = await this.rolesService.findOne(
      { id: roleId, user: userId },
      { populate: ['user'] as never },
    );

    if (!role) {
      throw new CodedNotFoundException(
        'user.invitation.not_found',
        'Invitation not found',
      );
    }

    if (role.invitationStatus !== InvitationStatus.PENDING) {
      throw new CodedConflictException(
        'user.invitation.already_processed',
        'This invitation has already been processed',
      );
    }

    role.invitationStatus = InvitationStatus.ACCEPTED;
    await this.rolesService.persistAndFlush(role);

    return { success: true, role };
  }

  async rejectInvitation(userId: number, roleId: number) {
    const role = await this.rolesService.findOne(
      { id: roleId, user: userId },
      { populate: ['user'] as never },
    );

    if (!role) {
      throw new CodedNotFoundException(
        'user.invitation.not_found',
        'Invitation not found',
      );
    }

    if (role.invitationStatus !== InvitationStatus.PENDING) {
      throw new CodedConflictException(
        'user.invitation.already_processed',
        'This invitation has already been processed',
      );
    }

    // Remove the invitation role
    await this.rolesService.remove(role);

    // Check if user has any other roles
    const user = await this.findOne(
      { id: userId },
      { populate: ['roles'] as never },
    );

    if (!user.roles || user.roles.length === 0) {
      // Create a USER role if no roles exist
      await this.rolesService.create({
        user,
        role: Role.USER,
        invitationStatus: InvitationStatus.ACCEPTED,
      });
    }

    return { success: true };
  }

  async updateProfile(
    userId: number,
    updateData: UpdateProfileDto,
  ): Promise<UserEntity> {
    const user = await this.findOne({ id: userId });

    if (!user) {
      throw new CodedNotFoundException('user.not_found', 'User not found');
    }

    // Update the fields
    if (updateData.firstName !== undefined) {
      user.firstName = updateData.firstName;
    }
    if (updateData.lastName !== undefined) {
      user.lastName = updateData.lastName;
    }
    await this.persistAndFlush(user);
    return user;
  }

  async updateProfilePicture(
    userId: number,
    profilePictureUrl: string,
  ): Promise<UserEntity> {
    const user = await this.findOne({ id: userId });

    if (!user) {
      throw new CodedNotFoundException('user.not_found', 'User not found');
    }

    user.profilePicture = profilePictureUrl;
    await this.persistAndFlush(user);
    return user;
  }

  async updatePhoneNumber(
    userId: number,
    newPhone: string,
  ): Promise<UserEntity> {
    const validatedPhone = parsePhoneNumberFromString(newPhone, 'IR');

    if (!validatedPhone?.isValid()) {
      throw new CodedBadRequestException(
        'auth.phone.invalid_format',
        'Phone number format is invalid.',
      );
    }

    // Check if phone number is already in use by another user
    const existingUser = await this.findOne({
      phone: validatedPhone.number,
    });

    if (existingUser && existingUser.id !== userId) {
      throw new CodedConflictException(
        'user.phone.already_used',
        'This phone number is already in use',
      );
    }

    const user = await this.findOne({ id: userId });
    if (!user) {
      throw new CodedNotFoundException('user.not_found', 'User not found');
    }

    user.phone = validatedPhone.number;
    await this.persistAndFlush(user);
    return user;
  }
}
