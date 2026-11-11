import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import {
  FeatureInterestFollowUp,
  FeatureInterestKey,
  FeatureInterestPilot,
  FeatureInterestState,
} from './feature-interest.constants';

/**
 * One agency's current interest in one future capability
 * (docs/engine/e4-agency-shell.md §Agency feature-demand evidence).
 *
 * Unique per `(agency, feature)`: several members, retries and renewals all
 * update this one row, so an agency is counted once per feature however many
 * employees click. Problem and workload are self-reported text, not observed
 * Instagram volume.
 *
 * Not an `AgencyInquiry`: that is a platform-contact message with a free-text
 * agency name. This is a typed relation to an agency that actually exists.
 */
@Entity()
@Unique({ properties: ['agency', 'feature'] })
export class AgencyFeatureInterestEntity extends BaseEntity<
  'pilot' | 'followUpStatus'
> {
  @ManyToOne(() => AgencyEntity)
  agency: AgencyEntity;

  @Enum({ items: () => FeatureInterestKey })
  feature: FeatureInterestKey;

  @Enum({ items: () => FeatureInterestState })
  interest: FeatureInterestState;

  @Property({ type: 'text', nullable: true })
  problem?: string | null;

  @Property({ type: 'text', nullable: true })
  workload?: string | null;

  @Enum({
    items: () => FeatureInterestPilot,
    default: FeatureInterestPilot.UNSPECIFIED,
  })
  pilot: FeatureInterestPilot = FeatureInterestPilot.UNSPECIFIED;

  /** The member who first recorded it. */
  @ManyToOne(() => UserEntity)
  createdBy: UserEntity;

  /** The member behind the latest substantive agency change. */
  @ManyToOne(() => UserEntity)
  updatedBy: UserEntity;

  /**
   * When the agency last changed what it is asking for. `updated_at` also
   * moves on admin follow-up, so it cannot answer that question.
   */
  @Property({ type: 'timestamp' })
  memberChangedAt: Date;

  @Enum({
    items: () => FeatureInterestFollowUp,
    default: FeatureInterestFollowUp.NEW,
  })
  @Index()
  followUpStatus: FeatureInterestFollowUp = FeatureInterestFollowUp.NEW;

  /** Internal working note. Never in a member response. */
  @Property({ type: 'text', nullable: true })
  adminNote?: string | null;

  /** The last admin follow-up action; a member-driven reopen leaves it as is. */
  @Property({ type: 'timestamp', nullable: true })
  followUpChangedAt?: Date | null;

  @ManyToOne(() => UserEntity, { nullable: true })
  followUpChangedBy?: UserEntity | null;

  /**
   * Set by verified removal. Readable text is cleared and the row leaves every
   * normal read and count; only the opaque identity remains.
   */
  @Property({ type: 'timestamp', nullable: true })
  erasedAt?: Date | null;
}
