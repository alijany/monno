import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  OneToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import {
  SUPPORTED_LOCALES,
  type AppLocale,
} from 'src/libs/i18n/i18n.constants';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { TourEntity } from 'src/tour/tour.entity';
import { UserEntity } from 'src/user/user.entity';
import { LeadEntity } from './lead.entity';
import {
  TRAVELER_REQUEST_NAME_MAX,
  TravelerRequestRejectReason,
  TravelerRequestStatus,
  TravelerRequestTransitionKind,
} from './traveler-request.constants';

/**
 * One traveler's request about one public tour, owned by the agency that
 * published it (docs/engine/e7-public-site.md §Traveler requests).
 *
 * Not a lead: a request becomes one only when staff accept it, and then links
 * to exactly that lead (`lead` is unique). Not an `AgencyInquiry` either —
 * that is a message to the platform team.
 *
 * Contact columns are nullable because verified removal clears them while the
 * row stays as the opaque replay anchor (`erasedAt` set). The phone is an
 * unverified callback detail, never an identity.
 */
@Entity()
@Index({ properties: ['agency', 'status', 'created_at'] })
export class TravelerRequestEntity extends BaseEntity<'status'> {
  @ManyToOne(() => AgencyEntity)
  agency: AgencyEntity;

  /**
   * The tour asked about. Null only if an admin later deletes the tour; the
   * title snapshot below keeps the request readable then.
   */
  @ManyToOne(() => TourEntity, { nullable: true, deleteRule: 'set null' })
  tour?: TourEntity | null;

  @Property({ nullable: true })
  tourTitle?: string | null;

  /** The opaque reference the traveler receives. */
  @Property({ type: 'uuid' })
  @Unique()
  receipt: string;

  /** The client's idempotency key; a repeat answers with the same receipt. */
  @Property({ type: 'uuid' })
  @Unique()
  requestKey: string;

  /**
   * Hash of the submitted payload, so a reused key with different content is
   * refused rather than answered. Cleared by erasure: it is derived from the
   * contact values.
   */
  @Property({ length: 64, nullable: true })
  fingerprint?: string | null;

  @Enum({ items: () => SUPPORTED_LOCALES })
  locale: AppLocale;

  @Property({ length: TRAVELER_REQUEST_NAME_MAX, nullable: true })
  contactName?: string | null;

  @Property({ length: 32, nullable: true })
  phone?: string | null;

  @Property({ type: 'text', nullable: true })
  message?: string | null;

  /** When the traveler ticked the agency-sharing consent; required to submit. */
  @Property({ type: 'timestamp' })
  consentAt: Date;

  @Enum({
    items: () => TravelerRequestStatus,
    default: TravelerRequestStatus.PENDING,
  })
  status: TravelerRequestStatus = TravelerRequestStatus.PENDING;

  @Enum({ items: () => TravelerRequestRejectReason, nullable: true })
  rejectReason?: TravelerRequestRejectReason | null;

  /** The staff's current internal note on a rejection. Never public. */
  @Property({ type: 'text', nullable: true })
  rejectNote?: string | null;

  /** The latest accept/reject/restore decision. */
  @Property({ type: 'timestamp', nullable: true })
  decidedAt?: Date | null;

  @ManyToOne(() => UserEntity, { nullable: true })
  decidedBy?: UserEntity | null;

  /** The one lead this request became; unique, so a second can never exist. */
  @OneToOne(() => LeadEntity, { nullable: true, owner: true, unique: true })
  lead?: LeadEntity | null;

  @Property({ type: 'timestamp', nullable: true })
  erasedAt?: Date | null;
}

/**
 * A request's typed, append-only history: when it arrived and every staff
 * decision since. `created_at` is the immutable time. Reports read these
 * instead of reconstructing history from the current status.
 */
@Entity()
@Index({ properties: ['agency', 'created_at'] })
export class TravelerRequestTransitionEntity extends BaseEntity {
  @ManyToOne(() => TravelerRequestEntity)
  @Index()
  request: TravelerRequestEntity;

  @ManyToOne(() => AgencyEntity)
  agency: AgencyEntity;

  @Enum({ items: () => TravelerRequestTransitionKind })
  kind: TravelerRequestTransitionKind;

  /** Null for `received`: the traveler has no account. */
  @ManyToOne(() => UserEntity, { nullable: true })
  actor?: UserEntity | null;

  @Enum({ items: () => TravelerRequestRejectReason, nullable: true })
  reason?: TravelerRequestRejectReason | null;
}
