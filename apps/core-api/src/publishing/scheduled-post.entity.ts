import { Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { TourEntity } from 'src/tour/tour.entity';
import {
  PublishFailureReason,
  ScheduledPostStatus,
} from './publishing.constants';

/**
 * One planned Instagram post (E2-M5 / E2-9).
 *
 * **This table is the schedule.** The Bull queue only executes; it does not
 * remember. A delayed job holding three weeks of state in Redis loses the post
 * silently on any flush or migration, and a silently lost post is the worst
 * failure a scheduling product can have. So `scheduledAt` here is the source of
 * truth and a minute-tick dispatcher claims what is due.
 *
 * Platform ids are strings, never numbers — Instagram ids exceed
 * `Number.MAX_SAFE_INTEGER` and round silently through `JSON.parse`
 * (`docs/e2-state.md`, gotchas).
 */
@Entity()
export class ScheduledPostEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  /**
   * The account this post was composed against, bound at schedule time rather
   * than resolved at fire time. If the agency later connects a *different*
   * Instagram account, this post fails loudly instead of publishing to an
   * account the author never chose — which matters because nothing here can be
   * deleted afterwards. Reconnecting the *same* account replaces its token on
   * this same row, so the ordinary case is unaffected.
   */
  @ManyToOne(() => InstagramAccountEntity)
  @Index()
  account: InstagramAccountEntity;

  /**
   * Optional tour link (product note, founder 2026-08-04): free-form posts are
   * first-class, and linking is the accelerator that carries the media→tour
   * mapping into {@link PublishedMediaEntity}. Nullable from day one so the
   * mapping table never needs backfilling when the tour picker lands.
   */
  @ManyToOne(() => TourEntity, { nullable: true })
  tour?: TourEntity;

  /** Public URL Meta's fetcher reads the image from. */
  @Property({ type: 'text' })
  assetUrl: string;

  /** Storage key behind {@link assetUrl}; kept so the object stays addressable. */
  @Property({ type: 'text' })
  assetKey: string;

  @Property({ type: 'text', nullable: true })
  caption?: string;

  /**
   * UTC. Composed in Tehran time in the panel; the conversion happens once, at
   * the edge, so nothing downstream has to guess a zone.
   */
  @Property({ type: 'timestamp' })
  @Index()
  scheduledAt: Date;

  @Enum({ items: () => ScheduledPostStatus })
  @Index()
  status: ScheduledPostStatus = ScheduledPostStatus.SCHEDULED;

  /** When a worker took the row. Also how an interrupted attempt is detected. */
  @Property({ type: 'timestamp', nullable: true })
  claimedAt?: Date;

  /** Publish attempts made. Increments on claim, so an interrupted run counts. */
  @Property({ default: 0 })
  attemptCount: number = 0;

  @Property({ nullable: true })
  igContainerId?: string;

  /**
   * Indexed because it is the join a webhook arrives on: a comment carries a
   * media id and nothing else that points back here, and the auto-reply lookup
   * runs on every comment under every one of the agency's posts.
   */
  @Property({ nullable: true })
  @Index()
  igMediaId?: string;

  @Property({ type: 'text', nullable: true })
  permalink?: string;

  @Property({ type: 'timestamp', nullable: true })
  publishedAt?: Date;

  @Enum({ items: () => PublishFailureReason, nullable: true })
  failureReason?: PublishFailureReason;

  /** Meta's own words, kept verbatim — our paraphrase would lose the diagnosis. */
  @Property({ type: 'text', nullable: true })
  failureDetail?: string;

  @Property({ type: 'timestamp', nullable: true })
  failedAt?: Date;

  // --- comment auto-reply (E2-M5.1) ----------------------------------------
  //
  // The rule lives on the post rather than in a table of its own because it is
  // part of what the agency composed: they write the caption that says "comment
  // اطلاعات" and the DM that answers it in the same breath, edit them in the
  // same panel, and there is exactly one rule per post. A separate table would
  // buy a lifecycle nobody asked for.

  /**
   * Off by default, and off is a real state — a post with a keyword typed but
   * the switch flipped back must not keep DMing people.
   */
  @Property({ default: false })
  autoReplyEnabled: boolean = false;

  /** Matched case- and shape-insensitively against the comment's text. */
  @Property({ type: 'text', nullable: true })
  autoReplyKeyword?: string;

  /**
   * The DM body, **written by the agency**. Deliberately not generated: this is
   * the one path in E2 that sends without a human in the loop, and it is only
   * safe because the words are the agency's own — nothing here can invent a
   * price (`docs/engine/e2-engagement-agent.md` §3, invariant 1).
   */
  @Property({ type: 'text', nullable: true })
  autoReplyMessage?: string;
}
