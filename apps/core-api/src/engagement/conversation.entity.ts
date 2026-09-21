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
import { PublishedMediaEntity } from 'src/publishing/published-media.entity';
import {
  EngagementMessageDirection,
  EngagementMessageKind,
} from './engagement.constants';

/**
 * One ordinary-DM thread between a connected account and one Instagram-scoped
 * participant.
 *
 * `latestInboundAt` is the single fact the 24h response window is computed
 * from, and it only ever moves forward: it is set from a verified customer
 * message timestamp, never from webhook receipt time, an echo, or a self-test
 * event (engine doc §"Webhook ingestion and response-window decisions"). Source
 * context (`sourceMedia`/`sourceIgCommentId`) is resolved once, at creation,
 * from a confirmed account-scoped participant match against existing comments
 * — never from a guessed username — and a miss is left permanently unlinked
 * rather than retried.
 */
@Entity()
@Unique({ properties: ['account', 'participantId'] })
export class ConversationEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  @ManyToOne(() => InstagramAccountEntity)
  @Index()
  account: InstagramAccountEntity;

  /** IGSID of the customer side of this thread. */
  @Property()
  participantId: string;

  @Property({ type: 'timestamp', nullable: true })
  @Index()
  latestInboundAt?: Date;

  /** Latest confirmed operator send; compared against `latestInboundAt` for needs-reply. */
  @Property({ type: 'timestamp', nullable: true })
  latestBusinessSentAt?: Date;

  /** Denormalised for the list preview so it stays a single-table query. */
  @Property({ type: 'timestamp', nullable: true })
  @Index()
  lastMessageAt?: Date;

  @Property({ type: 'text', nullable: true })
  lastMessagePreview?: string;

  @Enum({ items: () => EngagementMessageDirection, nullable: true })
  lastMessageDirection?: EngagementMessageDirection;

  @Enum({ items: () => EngagementMessageKind, nullable: true })
  lastMessageKind?: EngagementMessageKind;

  /** Known only when a confirmed comment-origin match exists; missing is normal. */
  @ManyToOne(() => PublishedMediaEntity, { nullable: true })
  sourceMedia?: PublishedMediaEntity;

  @Property({ nullable: true })
  sourceIgCommentId?: string;

  @Property({ type: 'timestamp', nullable: true })
  erasedAt?: Date;
}
