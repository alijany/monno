import { Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import { AgencyStatus } from './agency.constants';

/** A travel agency onboarded onto the platform (E4-1 groundwork). */
@Entity()
export class AgencyEntity extends BaseEntity {
  @Property()
  name: string;

  /**
   * The panel account this agency belongs to (E4-1). Nullable because agencies
   * also exist without an account: E1 created them admin-side for crawling,
   * before self-signup existed. One owner per agency is deliberate at MVP scale
   * (3–5 founding agencies) — team membership is post-MVP.
   */
  @ManyToOne(() => UserEntity, { nullable: true })
  @Index()
  owner?: UserEntity;

  @Enum({ items: () => AgencyStatus, default: AgencyStatus.PENDING })
  status: AgencyStatus = AgencyStatus.PENDING;

  /**
   * Why the agency is in its current status (E4-9). Activation gates public
   * listing (docs/engine/e7-public-site.md §2), and until now nothing recorded
   * who granted it or on what grounds. Internal — never in the agency-facing DTO.
   */
  @Property({ type: 'text', nullable: true })
  statusReason?: string;

  @Property({ type: 'timestamp', nullable: true })
  statusChangedAt?: Date;

  @ManyToOne(() => UserEntity, { nullable: true })
  statusChangedBy?: UserEntity;

  /** Official tourism license number, verified before activation. */
  @Property({ nullable: true })
  licenseNumber?: string;

  @Property({ nullable: true })
  phone?: string;

  @Property({ type: 'text', nullable: true })
  notes?: string;
}
