import { Entity, ManyToOne, Property, Unique } from '@mikro-orm/core';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';

/**
 * The claim that one platform admin was told one source is overdue.
 *
 * An overdue episode is identified by the frozen deadline it passed: only new
 * complete coverage moves that deadline, so the next episode is a new key. The
 * unique row is written before the notification is sent, which is what keeps
 * concurrent evaluators, restarts and retries to one alert per admin and
 * episode. Bounded and content-free: no tour, page or run detail is kept.
 */
@Entity()
@Unique({ properties: ['target', 'dueAt', 'recipient'] })
export class AgencyCrawlOverdueAlertEntity extends BaseEntity {
  @ManyToOne(() => CrawlTargetEntity, { deleteRule: 'cascade' })
  target: CrawlTargetEntity;

  @Property({ type: 'timestamp' })
  dueAt: Date;

  @ManyToOne(() => UserEntity, { deleteRule: 'cascade' })
  recipient: UserEntity;
}
