import { Entity, Enum, ManyToOne, Property, types } from '@mikro-orm/core';
import { BaseEntity } from '../libs/orm/orm.entity.base';
import { UserEntity } from '../user/user.entity';
import {
  NotificationType,
  NotificationStatus,
  NotificationCategory,
  NotificationEvent,
} from './notification.constants';

@Entity()
export class NotificationEntity extends BaseEntity {
  @ManyToOne(() => UserEntity, { nullable: true })
  user?: UserEntity;

  @Property({ nullable: true })
  recipientPhone?: string;

  /**
   * Where an EMAIL row was delivered. A column rather than a metadata key, for
   * the same reason {@link NotificationEntity.recipientPhone} is one: the
   * channel reads it to decide it can handle the row.
   */
  @Property({ nullable: true })
  recipientEmail?: string;

  @Property({ nullable: true, type: types.bigint })
  recipientChatId?: number;

  @Enum({ items: () => NotificationType })
  type: NotificationType;

  @Enum({
    items: () => NotificationCategory,
    default: NotificationCategory.GENERAL,
  })
  category: NotificationCategory;

  /**
   * What happened. Null on rows written before typed events existed and on
   * anything sent through the untyped `sendToUser`/`sendToAdmins` paths.
   */
  @Enum({ items: () => NotificationEvent, nullable: true })
  event?: NotificationEvent;

  /**
   * `text`, not the default `varchar(255)`: this is prose composed from
   * user-supplied values — an agency name, a suspension reason the operator may
   * write up to 1000 characters of — and it is also the escalation body, which
   * carries a subject line and a link on top of the sentence. At 255 the insert
   * failed and the notifier swallowed it, so a long suspension reason silently
   * lost the in-app record as well as its delivery: writes started 403-ing with
   * nothing in the panel to say why.
   */
  @Property({ type: 'text' })
  message: string;

  @Property({ nullable: true })
  link?: string;

  @Property({ type: 'json' })
  metadata: Record<string, any>;

  @Enum({
    items: () => NotificationStatus,
    default: NotificationStatus.PENDING,
  })
  status: NotificationStatus;

  @Property({ default: 'normal' })
  priority: 'low' | 'normal' | 'high';

  @Property({ default: false })
  isRead: boolean;

  @Property({ nullable: true })
  readAt?: Date;

  @Property({ nullable: true })
  sentAt?: Date;

  @Property({ type: 'text', nullable: true })
  errorMessage?: string;
}
