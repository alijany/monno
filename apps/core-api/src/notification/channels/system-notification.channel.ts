import { Injectable } from '@nestjs/common';
import { BaseNotificationChannel } from './base-notification.channel';
import { NotificationEntity } from '../notification.entity';
import { NotificationType } from '../notification.constants';
import { NotificationRepository } from '../repositories/notification.repository';

/**
 * The in-app record. There is nothing to send: the persisted row *is* the
 * delivery, and the panel reads it directly.
 *
 * The channel exists anyway because `NotificationDeliveryService` resolves a
 * channel per type and throws when it finds none — without this, every SYSTEM
 * row would land `failed` while being perfectly readable in the bell.
 */
@Injectable()
export class SystemNotificationChannel extends BaseNotificationChannel {
  get type(): NotificationType {
    return NotificationType.SYSTEM;
  }

  constructor(protected notificationRepository: NotificationRepository) {
    super(notificationRepository);
  }

  canHandle(notification: NotificationEntity): boolean {
    return notification.type === NotificationType.SYSTEM;
  }

  async send(): Promise<void> {
    // No-op by design; see the class comment.
  }
}
