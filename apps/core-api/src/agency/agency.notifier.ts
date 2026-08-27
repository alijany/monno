import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { SmsContent } from 'src/libs/i18n/i18n.templates.sms';
import { NotificationEvent } from 'src/notification/notification.constants';
import { NotificationService } from 'src/notification/services/notification.service';
import { InvitationStatus } from 'src/roles/roles.entity';
import { UserEntity } from 'src/user/user.entity';
import { AgencyMemberService } from './agency.member.service';

/** What a caller says; who receives it is resolved here. */
export interface AgencyNotification {
  message: string;
  link: string;
  /** Also send an SMS. Reserved for events that change whether you can work. */
  escalate?: boolean;
  /**
   * What the escalation SMS says, as a template plus its values. The language
   * is chosen where the recipient is known — this side never picks one.
   */
  sms?: SmsContent;
  priority?: 'low' | 'normal' | 'high';
  metadata?: Record<string, any>;
}

/**
 * The one place the agency domain notifies people.
 *
 * It exists for two reasons. Audience resolution belongs next to membership, so
 * a new event cannot invent its own idea of who a member is
 * (`docs/engine/notifications.md`, "The model"). And a notification is a report
 * of something that already happened: it must never surface as a failure of the
 * action it reports, which is why every path here swallows and logs instead of
 * throwing. Call sites do not wrap.
 *
 * One-way edge: this lives on the agency side of `AgencyModule` →
 * `NotificationModule`, so nothing under `notification/` learns what an agency
 * is.
 */
@Injectable()
export class AgencyNotifier {
  private readonly logger = new Logger(AgencyNotifier.name);

  constructor(
    private readonly notifications: NotificationService,
    @Inject(forwardRef(() => AgencyMemberService))
    private readonly members: AgencyMemberService,
  ) {}

  /** Notify one person. */
  async notifyUser(
    user: UserEntity,
    event: NotificationEvent,
    notification: AgencyNotification,
  ): Promise<void> {
    try {
      await this.notifications.sendEvent({
        userId: user.id,
        event,
        ...notification,
      });
    } catch (error) {
      this.logger.warn(
        `Could not notify user ${user.id} about ${event}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /**
   * Notify the agency's owner. The E1 crawl rows have no account behind them,
   * so a missing owner is expected and only worth a warning.
   */
  async notifyOwner(
    agencyId: number,
    event: NotificationEvent,
    notification: AgencyNotification,
  ): Promise<void> {
    let owner: UserEntity | null = null;

    try {
      owner = await this.members.findOwner(agencyId);
    } catch (error) {
      this.logger.warn(
        `Could not resolve owner of agency ${agencyId} for ${event}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return;
    }

    if (!owner) {
      this.logger.warn(
        `Agency ${agencyId} has no owner to notify about ${event}.`,
      );
      return;
    }

    await this.notifyUser(owner, event, notification);
  }

  /**
   * Notify everyone who can act for the agency. Accepted memberships only: an
   * open invitation grants nothing, and its holder has no panel to be sent to.
   */
  async notifyMembers(
    agencyId: number,
    event: NotificationEvent,
    notification: AgencyNotification,
  ): Promise<void> {
    let recipients: UserEntity[] = [];

    try {
      const memberships = await this.members.listMembers(agencyId);
      recipients = memberships
        .filter(
          (membership) =>
            membership.invitationStatus === InvitationStatus.ACCEPTED,
        )
        .map((membership) => membership.user);
    } catch (error) {
      this.logger.warn(
        `Could not resolve members of agency ${agencyId} for ${event}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return;
    }

    if (!recipients.length) {
      this.logger.warn(
        `Agency ${agencyId} has no accepted members to notify about ${event}.`,
      );
      return;
    }

    // Sequentially and independently: one unreachable member must not stop the
    // rest from being told.
    for (const recipient of recipients) {
      await this.notifyUser(recipient, event, notification);
    }
  }
}
