import { Entity, Enum, Index, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { CrawlTargetStatus, TargetAccessibility } from '../crawler.constants';

/**
 * A registered website the platform can crawl. One row per site.
 * `siteKey` links the target to its {@link CrawlerProvider} implementation.
 * Many targets may share one `siteKey` — a generic provider (e.g. the
 * recipe-driven agency-site executor) serves N sites, one target each.
 */
@Entity()
export class CrawlTargetEntity extends BaseEntity {
  /** Provider key, matching a registered `CrawlerProvider.metadata.siteKey`. */
  @Property()
  @Index()
  siteKey: string;

  @Property()
  name: string;

  @Property()
  baseUrl: string;

  /** Default entry path/url to crawl. */
  @Property({ nullable: true })
  startPath?: string;

  @Enum({
    items: () => CrawlTargetStatus,
    default: CrawlTargetStatus.NOT_CONFIGURED,
  })
  status: CrawlTargetStatus = CrawlTargetStatus.NOT_CONFIGURED;

  @Enum({
    items: () => TargetAccessibility,
    default: TargetAccessibility.UNKNOWN,
  })
  accessibility: TargetAccessibility = TargetAccessibility.UNKNOWN;

  /** Whether this target requires a logged-in session before crawling. */
  @Property({ default: false })
  requiresAuth: boolean = false;

  /** Free-form, provider-specific configuration. */
  @Property({ type: 'json', nullable: true })
  config?: Record<string, any>;

  @Property({ nullable: true })
  lastError?: string;

  @Property({ type: 'timestamp', nullable: true })
  lastCrawledAt?: Date;

  /**
   * When the newest run with an explicitly complete traversal started — the
   * only evidence that the whole source was read. A partial run, a fresh tour
   * or a schedule enqueue never moves it.
   */
  @Property({ type: 'timestamp', nullable: true })
  coverageVerifiedAt?: Date;

  /**
   * The frozen deadline for that evidence: the second expected occurrence
   * after it, computed with the schedule in effect at the time. Later
   * schedule edits do not move it; only new complete coverage does. Null while
   * no enabled schedule gives an expected occurrence — freshness unknown.
   */
  @Property({ type: 'timestamp', nullable: true })
  coverageDueAt?: Date;

  /**
   * When the freshness policy first anchored a source that had no complete
   * coverage yet: the instant missed initial refreshes are counted from. Not
   * an observation, and never displayed as one.
   */
  @Property({ type: 'timestamp', nullable: true })
  coverageEnrolledAt?: Date;
}
