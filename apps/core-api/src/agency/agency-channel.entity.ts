import { Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/core';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { AgencyChannelType, WebsiteReview } from './agency.constants';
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
}
