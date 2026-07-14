import { Entity, Index, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { GroundTruthExtraction } from './ground-truth.schema';

/**
 * One labeled page of a site's regression set (§7 of the engine design):
 * the page snapshot (object storage) plus the LLM ground-truth extraction
 * produced during M3 validation. Every future repair (M5) is re-validated
 * against these rows *without* new LLM cost — a repaired recipe replays the
 * stored snapshots and must still agree with the stored labels, so repairs
 * can't silently regress.
 *
 * Upserted by `(target, url)`: re-validating a site refreshes its labels
 * rather than accumulating stale duplicates.
 */
@Entity()
@Unique({ properties: ['target', 'url'] })
export class SiteSampleEntity extends BaseEntity {
  @ManyToOne(() => CrawlTargetEntity)
  @Index()
  target: CrawlTargetEntity;

  /** Page URL the sample was taken from (executor's final URL). */
  @Property()
  url: string;

  /** Recipe page type the page matched when sampled — regression replay
   *  re-executes the recipe against the snapshot as exactly this type. */
  @Property()
  pageType: string;

  /** Object-storage URL of the fetched HTML (regression snapshots are kept
   *  indefinitely per the §7 retention policy). Null when the upload failed;
   *  regression replay skips such rows with a warning. */
  @Property({ nullable: true })
  snapshotRef?: string;

  /** The LLM ground-truth labeling of the snapshot. */
  @Property({ type: 'json' })
  labeledExtraction: GroundTruthExtraction;

  @Property({ type: 'timestamp' })
  labeledAt: Date = new Date();

  /** Model that produced the label — labels are only as good as their model. */
  @Property({ nullable: true })
  model?: string;

  /** Recipe version under validation when the label was made. */
  @Property({ nullable: true })
  recipeVersion?: number;
}
