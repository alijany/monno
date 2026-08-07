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
import { TourEntity } from 'src/tour/tour.entity';
import { PublishedMediaSource } from './publishing.constants';
import { ScheduledPostEntity } from './scheduled-post.entity';

/**
 * The media→tour mapping (`docs/engine/e2-engagement-agent.md` §7, tier 1).
 *
 * This is the whole reason the planner materially improves the engagement
 * agent: a comment arriving under `igMediaId` X is a question about a *known*
 * tour, answered from that exact record with zero guessing, instead of an LLM
 * matching caption text against a catalogue.
 *
 * It is a table of its own rather than a column on {@link ScheduledPostEntity}
 * because the resolver's question is "what is this media about?" — asked of
 * media we did not schedule too (backfilled or hand-mapped posts, later), and
 * asked long after a scheduled post row might have been edited or removed.
 */
@Entity()
export class PublishedMediaEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  @ManyToOne(() => InstagramAccountEntity)
  @Index()
  account: InstagramAccountEntity;

  /**
   * The lookup key, and a string for the same reason every other platform id
   * is: it exceeds `Number.MAX_SAFE_INTEGER`. Unique, so a retried publish or a
   * later backfill of the same post collapses onto one row instead of giving
   * the resolver two answers.
   */
  @Property()
  @Unique()
  igMediaId: string;

  @Property({ type: 'text', nullable: true })
  permalink?: string;

  /** Null for free-form posts — the honest answer, and tiers 2/3 handle them. */
  @ManyToOne(() => TourEntity, { nullable: true })
  @Index()
  tour?: TourEntity;

  /** The planned post this came from, when there was one. */
  @ManyToOne(() => ScheduledPostEntity, { nullable: true })
  scheduledPost?: ScheduledPostEntity;

  @Enum({ items: () => PublishedMediaSource })
  source: PublishedMediaSource = PublishedMediaSource.PLANNER;

  /** As published — the text a commenter actually read. */
  @Property({ type: 'text', nullable: true })
  caption?: string;

  @Property({ type: 'timestamp' })
  publishedAt: Date;

  /** Filled by E2-M6 insights snapshots; empty until then. */
  @Property({ type: 'json', nullable: true })
  insights?: Record<string, unknown>;

  @Property({ type: 'timestamp', nullable: true })
  insightsAt?: Date;
}
