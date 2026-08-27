import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EventTypes } from '../../events/types';
import {
  renderEscalationEmail,
  renderFallbackEmail,
} from '../../libs/i18n/i18n.templates.email';
import { renderSmsContent } from '../../libs/i18n/i18n.templates.sms';
import {
  NotificationEvent,
  NotificationStatus,
  NotificationType,
} from '../notification.constants';
import { NotificationEntity } from '../notification.entity';
import { NotificationRepository } from '../repositories/notification.repository';
import {
  AdminNotificationRequest,
  DirectNotificationRequest,
  EventNotificationRequest,
  isAdminNotificationRequest,
  isDirectNotificationRequest,
  isEventNotificationRequest,
  isLogNotificationRequest,
  isUserNotificationRequest,
  LogNotificationRequest,
  NotificationChannelRequest,
  NotificationRequest,
  UserNotificationRequest,
} from '../types/notification-request.types';
import { UserEntity } from '../../user/user.entity';
import { UserResolverService } from './user-resolver.service';
import { ConfigService } from '@nestjs/config';

/**
 * Service responsible for dispatching notifications based on different request types
 * This service handles the business logic of determining how and where to send notifications
 */
@Injectable()
export class NotificationDispatcherService {
  constructor(
    private notificationRepository: NotificationRepository,
    private userResolver: UserResolverService,
    private readonly configService: ConfigService,
    private eventEmitter: EventEmitter2,
  ) {}

  /**
   * Main entry point for sending notifications
   * Routes to appropriate handler based on request type
   */
  async dispatch(request: NotificationRequest): Promise<NotificationEntity[]> {
    try {
      if (isDirectNotificationRequest(request)) {
        return this.handleDirectRequest(request);
      }

      // Before the user check: an event request also carries `userId`, but it
      // must not be routed into channel auto-detection, which is what turns
      // every user-facing notification into an SMS-only row.
      if (isEventNotificationRequest(request)) {
        return this.handleEventRequest(request);
      }

      if (isUserNotificationRequest(request)) {
        return this.handleUserRequest(request);
      }

      if (isAdminNotificationRequest(request)) {
        return this.handleAdminRequest(request);
      }

      if (isLogNotificationRequest(request)) {
        return this.handleLogNotification(request);
      }

      throw new Error('Invalid notification request type');
    } catch (error) {
      console.error('Failed to dispatch notification:', error);
      throw error;
    }
  }

  /**
   * Handle direct channel notifications
   */
  private async handleDirectRequest(
    request: DirectNotificationRequest,
  ): Promise<NotificationEntity[]> {
    const notifications: NotificationEntity[] = [];

    for (const channel of request.channels) {
      const notification = await this.createNotification({
        type: channel.type,
        user: request.userId,
        message: channel.message || request.message,
        recipientPhone: channel.recipientPhone,
        recipientChatId: channel.recipientChatId,
        link: request.link,
        metadata: request.metadata || {},
        priority: request.priority || 'normal',
      });

      notifications.push(notification);
      await this.emitForDelivery(notification);
    }

    return notifications;
  }

  /**
   * Handle a typed event: the in-app record first, one off-platform copy only
   * as an escalation.
   *
   * The two rows are independent by design. The SYSTEM row is created and
   * emitted before any escalation is attempted, and the escalation is wrapped
   * so that a missing address, an unreachable provider or a failed send can
   * never remove the record the user reads in the panel.
   *
   * Exactly one escalation row is written, never both channels: email when the
   * recipient has an address, SMS otherwise (founder decision 2026-08-27 —
   * email replaces SMS). Two rows would bill twice and double-count the same
   * event in any support view.
   */
  private async handleEventRequest(
    request: EventNotificationRequest,
  ): Promise<NotificationEntity[]> {
    const user = await this.userResolver.getUserById(request.userId);

    if (!user) {
      throw new Error(`User with ID ${request.userId} not found`);
    }

    const record = await this.createNotification({
      type: NotificationType.SYSTEM,
      event: request.event,
      message: request.message,
      user: user.id,
      link: request.link,
      metadata: request.metadata || {},
      priority: request.priority || 'normal',
    });

    await this.emitForDelivery(record);

    if (!request.escalate) return [record];

    if (!user.email && !user.phone) {
      console.warn(
        `No channel to escalate event ${request.event} to for user ${user.id}`,
      );
      return [record];
    }

    try {
      // Rendered here, not at the call site: this is the first point that
      // knows who the recipient is, and therefore the only point that knows
      // both what channel to reach them on and what language to write in.
      const escalation = user.email
        ? await this.createEmailEscalation(request, user)
        : await this.createSmsEscalation(request, user);

      await this.emitForDelivery(escalation);

      // Delivery reports failure by marking the row, not by throwing — the
      // channel pipeline swallows its own errors. Read it back so an
      // undelivered escalation is visible in the log next to who it was for.
      const delivered = await this.notificationRepository.findOne({
        id: escalation.id,
      });
      if (delivered?.status === NotificationStatus.FAILED) {
        console.warn(
          `${escalation.type} escalation failed for user ${user.id}, event ${
            request.event
          }: ${delivered.errorMessage ?? 'unknown error'}`,
        );
      }

      return [record, escalation];
    } catch (error) {
      console.error(
        `Failed to escalate event ${request.event} for user ${user.id}:`,
        error,
      );
      return [record];
    }
  }

  /**
   * One EMAIL row, rendered in the recipient's recorded language.
   *
   * The entity has a single `message` column, so the plain-text body lives
   * there and the subject and HTML part ride in `metadata` for the channel to
   * read. `metadata` is not shown to agency users on an EMAIL row — the
   * surfaces read SYSTEM rows only.
   */
  private async createEmailEscalation(
    request: EventNotificationRequest,
    user: UserEntity,
  ): Promise<NotificationEntity> {
    const link = this.absoluteLink(request.link);
    const email = request.sms
      ? renderEscalationEmail(request.sms, user.locale, link)
      : renderFallbackEmail(request.message, link);

    return this.createNotification({
      type: NotificationType.EMAIL,
      event: request.event,
      message: email.text,
      user: user.id,
      recipientEmail: user.email,
      link: request.link,
      metadata: {
        ...(request.metadata || {}),
        emailSubject: email.subject,
        emailHtml: email.html,
      },
      priority: request.priority || 'normal',
    });
  }

  /** One SMS row, for a recipient with a phone number and no address. */
  private async createSmsEscalation(
    request: EventNotificationRequest,
    user: UserEntity,
  ): Promise<NotificationEntity> {
    return this.createNotification({
      type: NotificationType.SMS,
      event: request.event,
      message: request.sms
        ? renderSmsContent(request.sms, user.locale)
        : request.message,
      user: user.id,
      recipientPhone: user.phone,
      link: request.link,
      metadata: request.metadata || {},
      priority: request.priority || 'normal',
    });
  }

  /**
   * An event's `link` is a panel path. A mail client has no origin to resolve
   * it against, so the escalation email carries the absolute URL — same base
   * the Instagram OAuth callback redirects to.
   */
  private absoluteLink(link?: string): string | undefined {
    if (!link) return undefined;
    if (/^https?:\/\//i.test(link)) return link;

    const base = this.configService
      .get<string>('APP_PUBLIC_URL', 'http://localhost:8000')
      .replace(/\/$/, '');

    return `${base}${link.startsWith('/') ? link : `/${link}`}`;
  }

  /**
   * Handle user-targeted notifications with channel auto-detection
   */
  private async handleUserRequest(
    request: UserNotificationRequest,
  ): Promise<NotificationEntity[]> {
    const user = await this.userResolver.getUserById(request.userId);

    if (!user) {
      throw new Error(`User with ID ${request.userId} not found`);
    }

    // Auto-detect channels if requested
    if (request.autoDetectChannels) {
      const availableChannels = await this.userResolver.getAvailableChannels(
        user,
      );
      const channels = this.buildChannelsFromTypes(
        availableChannels,
        user,
        request,
      );

      if (channels.length === 0) {
        console.warn(`No available channels found for user ${request.userId}`);
        return [];
      }

      return this.handleDirectRequest({
        ...request,
        channels,
      });
    }

    // Use preferred channels if specified
    if (request.preferredChannels) {
      const channels = this.buildChannelsFromTypes(
        request.preferredChannels,
        user,
        request,
      );
      return this.handleDirectRequest({
        ...request,
        channels,
      });
    }

    // Fallback: create single notification with user reference
    const notification = await this.createNotification({
      type: NotificationType.SYSTEM,
      message: request.message,
      user: user.id,
      link: request.link,
      metadata: request.metadata || {},
      priority: request.priority || 'normal',
    });

    await this.emitForDelivery(notification);
    return [notification];
  }

  /**
   * Handle admin notifications
   */
  private async handleAdminRequest(
    request: AdminNotificationRequest,
  ): Promise<NotificationEntity[]> {
    const adminUsers = await this.userResolver.getAdminUsers();

    if (adminUsers.length === 0) {
      console.warn('No admin users found for admin notification');
      return [];
    }

    const allNotifications: NotificationEntity[] = [];

    for (const admin of adminUsers) {
      try {
        const userRequest: UserNotificationRequest = {
          userId: admin.id,
          message: request.message,
          metadata: request.metadata,
          priority: request.priority,
          autoDetectChannels: true,
        };

        const notifications = await this.handleUserRequest(userRequest);
        allNotifications.push(...notifications);
      } catch (error) {
        console.error(
          `Failed to send notification to admin ${admin.id}:`,
          error,
        );
        // Continue with other admins
      }
    }

    return allNotifications;
  }

  /**
   * Handle log notifications
   */
  private async handleLogNotification(
    request: LogNotificationRequest,
  ): Promise<NotificationEntity[]> {
    const logChatId = this.configService.get<number>('BACKUP_CHAT_ID');
    if (!logChatId) {
      console.warn('No backup chat ID configured for log notifications');
      return [];
    }
    const notification = await this.createNotification({
      type: NotificationType.TELEGRAM_BOT,
      message: request.message,
      user: request.userId,
      metadata: request.metadata ?? {},
      recipientChatId: logChatId,
      priority: request.priority ?? 'normal',
    });
    await this.emitForDelivery(notification);
    return [notification];
  }

  /**
   * Build channel requests from notification types and user data
   */
  private buildChannelsFromTypes(
    types: NotificationType[],
    user: any,
    request: UserNotificationRequest,
  ): NotificationChannelRequest[] {
    const channels: NotificationChannelRequest[] = [];

    for (const type of types) {
      const channel: NotificationChannelRequest = { type };

      // Set recipient information based on channel type
      switch (type) {
        case NotificationType.SMS:
          if (user.phone) {
            channel.recipientPhone = user.phone;
            // Use SMS-specific message if provided
            if (request.smsMessage) {
              channel.message = request.smsMessage;
            }
          }
          break;

        case NotificationType.TELEGRAM_BOT:
          if (user.chatId) {
            channel.recipientChatId = user.chatId;
          }
          break;

        // Add other channel types as needed
      }

      channels.push(channel);
    }

    return channels;
  }

  /**
   * Create a notification entity
   */
  private async createNotification(data: {
    type: NotificationType;
    event?: NotificationEvent;
    message: string;
    user?: number;
    recipientPhone?: string;
    recipientEmail?: string;
    link?: string;
    recipientChatId?: number;
    metadata: Record<string, any>;
    priority: 'low' | 'normal' | 'high';
  }): Promise<NotificationEntity> {
    return this.notificationRepository.create(data);
  }

  /**
   * Emit notification for delivery by channel providers
   */
  private async emitForDelivery(
    notification: NotificationEntity,
  ): Promise<void> {
    await this.eventEmitter.emitAsync(
      EventTypes.NOTIFICATION_CREATED,
      notification,
    );
  }
}
