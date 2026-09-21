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
  EngagementCommentDirection,
  EngagementCommentSendStatus,
} from './engagement.constants';

/**
 * A comment or public reply under planner-owned Instagram media.
 *
 * Incoming webhooks and explicit Graph refreshes converge on `igCommentId`.
 * An operator reply is inserted first with `requestKey` and no Instagram id;
 * this durable intent is what prevents a double-click or concurrent API call
 * from silently posting twice. Platform ids stay strings end to end.
 */
@Entity()
export class EngagementCommentEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  @ManyToOne(() => InstagramAccountEntity)
  @Index()
  account: InstagramAccountEntity;

  @ManyToOne(() => PublishedMediaEntity)
  @Index()
  publishedMedia: PublishedMediaEntity;

  @Property()
  @Index()
  igMediaId: string;

  @Property({ nullable: true })
  @Unique()
  igCommentId?: string;

  /** Instagram id of the top-level comment; null means this is top-level. */
  @Property({ nullable: true })
  @Index()
  parentIgCommentId?: string;

  /** Client-generated idempotency key for a public reply intent. */
  @Property({ nullable: true })
  @Unique()
  requestKey?: string;

  @Enum({ items: () => EngagementCommentDirection })
  @Index()
  direction: EngagementCommentDirection;

  @Enum({ items: () => EngagementCommentSendStatus })
  @Index()
  sendStatus: EngagementCommentSendStatus;

  @Property({ nullable: true })
  authorId?: string;

  @Property({ nullable: true })
  authorUsername?: string;

  /** Cleared for a confirmed delete or accepted privacy-removal request. */
  @Property({ type: 'text', nullable: true })
  text?: string;

  /** Verified Instagram creation timestamp; webhook emission time is not used. */
  @Property({ type: 'timestamp', nullable: true })
  @Index()
  commentedAt?: Date;

  @Property({ type: 'timestamp', nullable: true })
  sentAt?: Date;

  @Property({ type: 'text', nullable: true })
  failureDetail?: string;

  /** True only when retry is known not to duplicate an Instagram mutation. */
  @Property({ nullable: true })
  failureRetryable?: boolean;

  @Property({ type: 'timestamp', nullable: true })
  deletedAt?: Date;

  @Property({ type: 'timestamp', nullable: true })
  erasedAt?: Date;
}
