import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as _ from 'lodash';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { S3StorageService } from 'src/storage/s3-storage.service';
import { v4 as uuidv4 } from 'uuid';
import { InviteUserDto } from './dtos/invitation.dto';
import { UpdateProfileDto } from './dtos/update-profile.dto';
import { UsersGetDto } from './dtos/user.get.dto';
import { UserEntity } from './user.entity';
import { UserService } from './user.service';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly s3StorageService: S3StorageService,
  ) {}

  @Post()
  @Roles(Role.ADMIN)
  async inviteUser(@Body(...formPipes) inviteDto: InviteUserDto) {
    return this.userService.inviteUserByRole(inviteDto);
  }

  @Delete('roles/:roleId')
  @Roles(Role.ADMIN)
  async removePlatformRole(
    @Param('roleId', ParseIntPipe) roleId: number,
    @CurrentUser() actor: UserEntity,
  ) {
    await this.userService.removePlatformRole(roleId, actor.id);
    return { success: true };
  }

  @Get()
  @Roles(Role.ADMIN)
  async getAllUsers(
    @CurrentUser() actor: UserEntity,
    @Query(...validationPipes) filters?: UsersGetDto,
  ): Promise<{
    items: any[];
    meta: { page: number; limit: number; total: number; pageCount: number };
  }> {
    const { search, role, status } = filters ?? {};
    // Query transformation is not enabled globally in this app, so keep the
    // response contract numeric even when Express hands us string values.
    const page = Number(filters?.page ?? 0);
    const limit = Number(filters?.limit ?? 10);

    const normalizedSearch = search?.trim();
    const where = {
      ...(normalizedSearch
        ? {
            $or: [
              { firstName: { $ilike: `%${normalizedSearch}%` } },
              { lastName: { $ilike: `%${normalizedSearch}%` } },
              { phone: { $ilike: `%${normalizedSearch}%` } },
              // An account created by email or Google sign-in has no phone, so
              // without this its owner cannot be found by anything they own.
              { email: { $ilike: `%${normalizedSearch}%` } },
            ],
          }
        : {}),
      ...(role || status
        ? {
            roles: {
              agency: null,
              ...(role ? { role } : {}),
              ...(status ? { invitationStatus: status } : {}),
            },
          }
        : {}),
    };

    const [users, total] = await this.userService.findAll(where, {
      orderBy: { created_at: 'DESC' },
      limit,
      offset: page * limit,
      populate: ['roles', 'roles.agency'] as never,
    });

    const items = users.map((user) => {
      const roles = user.roles ? user.roles.getItems() : [];
      const platformRoles = _.uniqBy(
        roles.filter((assignedRole) => !assignedRole.agency),
        'role',
      ).map((assignedRole) => ({
        id: assignedRole.id,
        role: assignedRole.role,
        status: assignedRole.invitationStatus,
        grantedAt: assignedRole.created_at,
      }));
      const agencyMemberships = roles
        .filter((assignedRole) => !!assignedRole.agency)
        .map((assignedRole) => ({
          id: assignedRole.id,
          agencyId: assignedRole.agency.id,
          agencyName: assignedRole.agency.name,
          role: assignedRole.role,
          status: assignedRole.invitationStatus,
        }));

      return {
        id: user.id,
        isSelf: user.id === actor.id,
        name: user.name,
        phone: user.phone,
        // Either identity may be the only one this account has; the panel picks
        // whichever is present (`users.component.list.tsx`).
        email: user.email,
        createdAt: user.created_at,
        platformRoles,
        agencyMemberships,
      };
    });

    return {
      items,
      meta: {
        page,
        limit,
        total,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  @Patch('profile')
  async updateProfile(
    @CurrentUser() user: UserEntity,
    @Body(...formPipes) updateProfileDto: UpdateProfileDto,
  ) {
    const updatedUser = await this.userService.updateProfile(
      user.id,
      updateProfileDto,
    );
    return updatedUser;
  }

  @Post('profile/picture')
  @UseInterceptors(FileInterceptor('file'))
  async uploadProfilePicture(
    @CurrentUser() user: UserEntity,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new CodedBadRequestException(
        'user.avatar.file_missing',
        'No file was uploaded',
      );
    }

    // Validate file type
    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/jpg',
    ];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new CodedBadRequestException(
        'user.avatar.invalid_type',
        'Invalid file format. Only images are allowed',
      );
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      throw new CodedBadRequestException(
        'user.avatar.too_large',
        'File size exceeds 5 MB',
        { megabytes: maxSize / (1024 * 1024) },
      );
    }

    // Generate unique filename
    const fileExtension = file.originalname.split('.').pop();
    const filename = `${uuidv4()}.${fileExtension}`;

    // Upload to S3
    const fileUrl = await this.s3StorageService.uploadBuffer(
      file.buffer,
      filename,
      file.mimetype,
      'profile-pictures',
    );

    // Update user profile picture
    const updatedUser = await this.userService.updateProfilePicture(
      user.id,
      fileUrl,
    );

    return { profilePicture: updatedUser.profilePicture };
  }
}
