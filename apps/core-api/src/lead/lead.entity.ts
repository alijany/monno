import { Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import {
  LEAD_CONTACT_DETAILS_MAX,
  LEAD_CONTACT_NAME_MAX,
  LEAD_NEXT_ACTION_MAX,
  LEAD_OUTCOME_LABEL_MAX,
  LEAD_SOURCE_LABEL_MAX,
  LEAD_TITLE_MAX,
  LeadActivityKind,
  LeadCaptureMethod,
  LeadStatus,
} from './lead.constants';

/**
 * One staff-named piece of additional information. `id` is stable for the
 * entry's whole life, so a rename or value edit stays the same entry and later
 * reports never have to guess whether "budget" and "Budget" were one field.
 */
export interface LeadEntry {
  id: string;
  label: string;
  value: string;
}

/**
 * One agency-owned follow-up matter (docs/engine/e2-engagement-agent.md
 * §2026-10 learning phase). Only `title` is required; everything else is what
 * the staff member chose to keep.
 *
 * Not a conversation, not an inquiry to the platform, and not a qualification:
 * capturing a lead is a staff decision and nothing more.
 *
 * Content columns are nullable because erasure clears them while the row stays
 * as the anchor for its non-content activity evidence (`erasedAt` set).
 */
@Entity()
@Index({ properties: ['agency', 'lastActivityAt'] })
export class LeadEntity extends BaseEntity<
  'entries' | 'ownerDecisionExplicit' | 'status' | 'nextActionAllDay'
> {
  @ManyToOne(() => AgencyEntity)
  agency: AgencyEntity;

  @Enum({ items: () => LeadCaptureMethod })
  captureMethod: LeadCaptureMethod;

  @Property({ length: LEAD_TITLE_MAX, nullable: true })
  title?: string;

  @Property({ length: LEAD_CONTACT_NAME_MAX, nullable: true })
  contactName?: string;

  /** Phone, handle, email — whatever the staff member wrote down. */
  @Property({ length: LEAD_CONTACT_DETAILS_MAX, nullable: true })
  contactDetails?: string;

  /** Staff-typed provenance. Recordkeeping only; never a connected channel. */
  @Property({ length: LEAD_SOURCE_LABEL_MAX, nullable: true })
  sourceLabel?: string;

  @Property({ type: 'text', nullable: true })
  notes?: string;

  @Property({ type: 'json' })
  entries: LeadEntry[] = [];

  /** Responsibility, not access: every member still reads and edits the lead. */
  @ManyToOne(() => UserEntity, { nullable: true })
  owner?: UserEntity;

  /**
   * Set once a person has explicitly assigned or cleared the owner. From then
   * on a recorded response never claims the lead automatically — an explicit
   * decision outranks a later automatic one.
   */
  @Property({ default: false })
  ownerDecisionExplicit: boolean = false;

  @Enum({ items: () => LeadStatus, default: LeadStatus.OPEN })
  status: LeadStatus = LeadStatus.OPEN;

  @Property({ type: 'timestamp', nullable: true })
  closedAt?: Date;

  /**
   * The current agency-authored outcome, in their own words. Kept across a
   * reopen so a later close can start from it; history keeps each close's own
   * label separately.
   */
  @Property({ length: LEAD_OUTCOME_LABEL_MAX, nullable: true })
  outcomeLabel?: string;

  @Property({ type: 'text', nullable: true })
  outcomeNote?: string;

  /**
   * The one optional next action. `nextActionId` is its identity: edits keep
   * it, while completing, clearing or cancelling ends it. Commands name the id
   * they act on, so a stale form cannot complete a different action.
   */
  @Property({ type: 'uuid', nullable: true })
  nextActionId?: string;

  @Property({ length: LEAD_NEXT_ACTION_MAX, nullable: true })
  nextActionText?: string;

  /** Internal work time only — never a send or reminder schedule. */
  @Property({ type: 'timestamp', nullable: true })
  @Index()
  nextActionDueAt?: Date;

  /** The due time is the end of a day the staff member chose, not a time of day. */
  @Property({ default: false })
  nextActionAllDay: boolean = false;

  @Property({ type: 'timestamp' })
  lastActivityAt: Date;

  @Enum({ items: () => LeadActivityKind })
  lastActivityKind: LeadActivityKind;

  /** Set by the verified-request erasure; erased leads disappear from reads. */
  @Property({ type: 'timestamp', nullable: true })
  erasedAt?: Date;
}
