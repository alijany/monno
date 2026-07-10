import { Entity, Enum, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { AgencyStatus } from './agency.constants';

/** A travel agency onboarded onto the platform (E4-1 groundwork). */
@Entity()
export class AgencyEntity extends BaseEntity {
  @Property()
  name: string;

  @Enum({ items: () => AgencyStatus, default: AgencyStatus.PENDING })
  status: AgencyStatus = AgencyStatus.PENDING;

  /** Official tourism license number, verified before activation. */
  @Property({ nullable: true })
  licenseNumber?: string;

  @Property({ nullable: true })
  phone?: string;

  @Property({ type: 'text', nullable: true })
  notes?: string;
}
