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
import { CommentReplyStatus } from './publishing.constants';
import { ScheduledPostEntity } from './scheduled-post.entity';

/**
 * One automated DM, sent because one comment matched one post's keyword.
 *
 * **This row is the claim, not the receipt.** It is written *before* the send,
 * and `igCommentId` is unique — so the insert itself is what guarantees Meta's
 * hard rule of exactly one private reply per comment. That guarantee has to be
 * a database constraint rather than a check-then-send, because Meta retries
 * failed webhook deliveries for 36 hours: duplicates are not a risk here, they
 * are a certainty, and two API replicas can be handling the same retry in the
 * same millisecond. It is the same shape as the publish claim
 * (`docs/engine/e2-engagement-agent.md` §8.1, decision 2) for the same reason —
 * a DM, like a post, cannot be unsent.
 *
 * It doubles as the audit trail: what the panel counts when it tells the agency
 * how many people this post has answered.
 *
 * Every platform id is a `string`. Instagram ids exceed
 * `Number.MAX_SAFE_INTEGER` and round silently through `JSON.parse`
 * (`docs/e2-state.md`) — and a rounded id here would collide the very
 * idempotency key this table exists to provide.
 */
@Entity()
export class CommentAutoReplyEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  @ManyToOne(() => InstagramAccountEntity)
  @Index()
  account: InstagramAccountEntity;

  /** The post whose rule fired. Also how the panel counts replies per post. */
  @ManyToOne(() => ScheduledPostEntity)
  @Index()
  scheduledPost: ScheduledPostEntity;

  /** The idempotency key — see the class note. */
  @Property()
  @Unique()
  igCommentId: string;

  /** Denormalised from the post so the audit row stands on its own. */
  @Property()
  igMediaId: string;

  /** IGSID of whoever commented; the address the DM went to. */
  @Property({ nullable: true })
  commenterId?: string;

  /** Shown beside the triggering comment in the agency workspace. */
  @Property({ nullable: true })
  commenterUsername?: string;

  /** Exact disclosed message attempted for new claims; old rows stay unknown. */
  @Property({ type: 'text', nullable: true })
  messageText?: string;

  @Property({ nullable: true })
  recipientId?: string;

  @Property({ nullable: true })
  messageId?: string;

  @Enum({ items: () => CommentReplyStatus })
  @Index()
  status: CommentReplyStatus = CommentReplyStatus.PENDING;

  @Property({ type: 'timestamp', nullable: true })
  sentAt?: Date;

  /** Meta's own words, token-scrubbed — same convention as a failed publish. */
  @Property({ type: 'text', nullable: true })
  failureDetail?: string;

  /** Privacy erasure keeps the comment-id claim but removes personal content. */
  @Property({ type: 'timestamp', nullable: true })
  erasedAt?: Date;
}
