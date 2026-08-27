import { Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/core';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import {
  AppLocale,
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
} from 'src/libs/i18n/i18n.constants';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import {
  AgencyChannelType,
  WebsiteReview,
  WebsiteReviewStatus,
} from './agency.constants';
import { AgencyEntity } from './agency.entity';

/**
 * One content channel of an agency (website URL, Telegram channel, ...).
 * Data is only ever ingested from a channel with an explicit, recorded
 * opt-in — the product's hard rule (no covert scraping).
 */
@Entity()
export class AgencyChannelEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  agency: AgencyEntity;

  @Enum(() => AgencyChannelType)
  type: AgencyChannelType;

  /** Channel address: site URL, Telegram channel handle, Instagram handle. */
  @Property()
  address: string;

  /** Whether the agency granted permission to ingest from this channel. */
  @Property({ default: false })
  optIn: boolean = false;

  /** When consent was granted (kept for the audit trail). */
  @Property({ type: 'timestamp', nullable: true })
  consentAt?: Date;

  /**
   * The language this channel publishes its tours in. Not a translation
   * setting and not detected per tour: one agency site publishes in one
   * language, and an operator records which
   * (`docs/engine/localization.md` §"Crawled content"). The public listing
   * uses it to decide whether a visitor can read the source's own wording.
   */
  @Enum({ items: () => [...SUPPORTED_LOCALES], default: DEFAULT_LOCALE })
  contentLanguage: AppLocale = DEFAULT_LOCALE;

  /**
   * For website channels: the crawl target executing this channel's
   * extraction. The tour sink resolves the owning agency through this link.
   */
  @ManyToOne(() => CrawlTargetEntity, { nullable: true })
  @Index()
  crawlTarget?: CrawlTargetEntity;

  /**
   * For website channels: the Tier-0 acceptance outcome recorded when an
   * operator reviewed the site (E4-9). Evidence for the activation decision —
   * a failing check is a finding about *this channel*, never a rejection of the
   * agency (docs/discovery/agency-site-standards.md §Tier 0).
   */
  @Property({ type: 'json', nullable: true })
  review?: WebsiteReview;

  /**
   * The operator's acceptance decision on this address (E4-10). Indexed
   * because the review queue filters on it — that query is the reason this is
   * a column and {@link review} stays JSON.
   */
  @Enum({
    items: () => WebsiteReviewStatus,
    default: WebsiteReviewStatus.PENDING,
  })
  @Index()
  reviewStatus: WebsiteReviewStatus = WebsiteReviewStatus.PENDING;

  /**
   * When the decision was made. Authoritative — `review.checkedAt` carries the
   * same instant so the evidence blob stays self-describing, but it is absent
   * on a rejection recorded without a checklist.
   */
  @Property({ type: 'timestamp', nullable: true })
  reviewedAt?: Date;

  /** Null on rows back-filled by migration: nobody recorded who decided. */
  @ManyToOne(() => UserEntity, { nullable: true })
  reviewedBy?: UserEntity;

  /** Why the operator decided as they did. Internal — never agency-facing. */
  @Property({ type: 'text', nullable: true })
  reviewNote?: string;
}
