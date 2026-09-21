import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { ConversationEntity } from './conversation.entity';
import {
  EngagementMessageDirection,
  EngagementMessageKind,
  EngagementMessageSendStatus,
} from './engagement.constants';

/**
 * One message in a {@link ConversationEntity} thread.
 *
 * Every event — real inbound, an outgoing echo, or our own confirmed send —
 * converges on the unique `platformMessageId` (Meta's `mid`, which the Send
 * API also returns as `message_id` for the echo we generate): the same shape
 * as `EngagementCommentEntity.igCommentId`, and for the same reason. An
 * outbound attempt is inserted first with `requestKey` and no platform id,
 * which is what stops a double-click or concurrent submit from sending twice.
 */
@Entity()
export class MessageEntity extends BaseEntity {
  @ManyToOne(() => ConversationEntity)
  @Index()
  conversation: ConversationEntity;

  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  @ManyToOne(() => InstagramAccountEntity)
  @Index()
  account: InstagramAccountEntity;

  @Enum({ items: () => EngagementMessageDirection })
  @Index()
  direction: EngagementMessageDirection;

  @Enum({ items: () => EngagementMessageKind })
  kind: EngagementMessageKind = EngagementMessageKind.TEXT;

  @Enum({ items: () => EngagementMessageSendStatus })
  @Index()
  sendStatus: EngagementMessageSendStatus;

  @Property({ nullable: true })
  @Unique()
  platformMessageId?: string;

  /** Client-generated idempotency key for an outbound send intent. */
  @Property({ nullable: true })
  @Unique()
  requestKey?: string;

  /** Cleared for `unsupported` events and for an accepted privacy-removal request. */
  @Property({ type: 'text', nullable: true })
  text?: string;

  /** Verified message timestamp from the webhook payload; never receipt time. */
  @Property({ type: 'timestamp', nullable: true })
  sourceTimestamp?: Date;

  @Property({ type: 'timestamp', nullable: true })
  sentAt?: Date;

  @Property({ type: 'text', nullable: true })
  failureDetail?: string;

  /** True only when retry is known not to duplicate an Instagram send. */
  @Property({ nullable: true })
  failureRetryable?: boolean;

  @Property({ type: 'timestamp', nullable: true })
  erasedAt?: Date;
}
