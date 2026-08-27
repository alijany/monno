import { Injectable } from '@nestjs/common';
import { BaseNotificationChannel } from './base-notification.channel';
import { NotificationEntity } from '../notification.entity';
import { NotificationType } from '../notification.constants';
import { NotificationRepository } from '../repositories/notification.repository';
import { MailService } from '../../mail/mail.service';

/**
 * Email delivery for an escalated event.
 *
 * Shaped like `sms-notification.channel.ts`: `canHandle` reads the recipient
 * column, `send` calls one transport. The entity has a single `message`
 * column, which holds the plain-text body; the subject and the HTML part
 * travel in `metadata`, written by the dispatcher when it rendered them.
 */
@Injectable()
export class EmailNotificationChannel extends BaseNotificationChannel {
  // Type getter for better type inference
  get type(): NotificationType {
    return NotificationType.EMAIL;
  }

  constructor(
    protected notificationRepository: NotificationRepository,
    private mailService: MailService,
  ) {
    super(notificationRepository);
  }

  canHandle(notification: NotificationEntity): boolean {
    return (
      notification.type === NotificationType.EMAIL &&
      !!notification.recipientEmail
    );
  }

  async send(notification: NotificationEntity): Promise<void> {
    if (!notification.recipientEmail) {
      throw new Error('Email notification missing recipient email address');
    }

    // `MailService` reports a failed send rather than throwing, so that a
    // transport error can never break a sign-in. Here the opposite is wanted:
    // the row must be marked FAILED, which the delivery pipeline does from a
    // thrown error.
    const result = await this.mailService.sendMail({
      to: notification.recipientEmail,
      subject: notification.metadata?.emailSubject ?? notification.message,
      text: notification.message,
      html: notification.metadata?.emailHtml ?? notification.message,
    });

    if (!result.success) {
      throw new Error(
        `Mail transport rejected the message to ${notification.recipientEmail}`,
      );
    }
  }

  getPriority(): number {
    return 1; // Lower priority for email
  }
}
