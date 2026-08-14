import { Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import {
  AgencyInquiryKind,
  AgencyInquiryLocale,
  AgencyInquiryStatus,
} from './agency-inquiry.constants';

/** A demo request or question submitted from the public agency landing page. */
@Entity()
export class AgencyInquiryEntity extends BaseEntity {
  @Enum({ items: () => AgencyInquiryKind })
  kind: AgencyInquiryKind;

  @Enum({ items: () => AgencyInquiryStatus })
  @Index()
  status: AgencyInquiryStatus = AgencyInquiryStatus.NEW;

  @Property({ length: 120 })
  agencyName: string;

  @Property({ length: 100 })
  contactName: string;

  @Property({ length: 11 })
  phone: string;

  @Property({ type: 'text', nullable: true })
  message?: string;

  @Enum({ items: () => AgencyInquiryLocale })
  locale: AgencyInquiryLocale;

  /** The operator's current working note. Intentionally not public. */
  @Property({ type: 'text', nullable: true })
  adminNote?: string;

  @Property({ type: 'timestamp', nullable: true })
  statusChangedAt?: Date;

  @ManyToOne(() => UserEntity, { nullable: true })
  statusChangedBy?: UserEntity;
}
