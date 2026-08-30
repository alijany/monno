import { Entity, Enum, Index, ManyToOne, Unique } from '@mikro-orm/core';
import { CrawlJobEntity } from 'src/crawler/jobs/crawl-job.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { TourChangeKind } from './tour.constants';
import { TourEntity } from './tour.entity';

/**
 * What one crawl run did to one tour (E1-13).
 *
 * The gap this closes: `CrawlJobStats` proves *how many* tours a run changed
 * and `TourEntity.sourceStatus` proves where a tour stands *now*, but neither
 * can name which tour a run touched, and `updated_at` moves for reasons that
 * have nothing to do with a crawl. Reconstructing a timeline from those fields
 * would invent both the intermediate states and the run attribution.
 *
 * It lives in the tour module rather than in `crawler/` for the reason the
 * whole engine seam exists: `CrawlerModule` never learns what a tour is. The
 * dependency runs one way, tours → crawler, exactly as `TourSink` already does.
 *
 * Changes only, and only what a run *decided*: no raw payload, no field values,
 * no recipe selector, no snapshot. Who, when, which run, which transition —
 * the current tour row supplies the title and URL that identify it.
 */
@Entity()
// The write guard behind "a re-processed job records nothing twice": one run
// can only have decided one thing of each kind about one tour.
@Unique({ properties: ['job', 'tour', 'kind'] })
// The two reads this table exists for: one run's changes, and one tour's
// history. Both are ordered newest first, so the time column is part of them.
@Index({ properties: ['job', 'created_at'] })
@Index({ properties: ['tour', 'created_at'] })
export class TourChangeEntity extends BaseEntity {
  /**
   * The run that committed the change. Cascades with the job (which cascades
   * with its target): a change attributed to a run nobody can open is not
   * evidence, and keeping it would leave rows pointing at nothing.
   */
  @ManyToOne(() => CrawlJobEntity, { deleteRule: 'cascade' })
  job: CrawlJobEntity;

  @ManyToOne(() => TourEntity, { deleteRule: 'cascade' })
  tour: TourEntity;

  @Enum({ items: () => TourChangeKind })
  kind: TourChangeKind;
}
