import { Injectable } from '@nestjs/common';
import { SmsService } from 'src/sms/sms.service';
import { UserService } from 'src/user/user.service';
import { Role } from '../../roles/roles.constants';
import { InvitationStatus } from '../../roles/roles.entity';
import { RolesService } from '../../roles/roles.service';
import { UserEntity } from '../../user/user.entity';
import { NotificationType } from '../notification.constants';
import { IUserResolver } from '../types/user-resolver.interface';

@Injectable()
export class UserResolverService implements IUserResolver {
  constructor(
    private rolesService: RolesService,
    private readonly userService: UserService,
    private readonly sms: SmsService,
  ) {}

  async getUserById(userId: number): Promise<UserEntity | null> {
    return this.userService.findOne({ id: userId });
  }

  async getAdminUsers(): Promise<UserEntity[]> {
    try {
      const adminRoles = await this.rolesService.findAll(
        {
          agency: null,
          role: Role.ADMIN,
          invitationStatus: InvitationStatus.ACCEPTED,
        },
        { populate: ['user'] as never },
      );

      return adminRoles[0].map((role) => role.user);
    } catch (error) {
      console.error('Failed to fetch admin users:', error);
      return [];
    }
  }

  async getAvailableChannels(user: UserEntity): Promise<NotificationType[]> {
    const channels: NotificationType[] = [];

    // Before SMS: email replaced SMS as the off-platform channel wherever the
    // recipient has an address (`docs/engine/notifications.md`, "Channels").
    if (user.email) {
      channels.push(NotificationType.EMAIL);
    }

    // A deployment with no SMS provider does not offer the channel even to a
    // recipient who has a number: the escalation would fail at send time, and
    // the in-app record is what the reader acts on either way
    // (`docs/engine/notifications.md`, "Channels").
    if (user.phone && this.sms.isEnabled) {
      channels.push(NotificationType.SMS);
    }

    if (user.chatId) {
      channels.push(NotificationType.TELEGRAM_BOT);
    }

    return channels;
  }

  async hasChannel(
    user: UserEntity,
    channel: NotificationType,
  ): Promise<boolean> {
    const availableChannels = await this.getAvailableChannels(user);
    return availableChannels.includes(channel);
  }
}
