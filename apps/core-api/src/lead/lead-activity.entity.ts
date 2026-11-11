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
  LeadActivityEvidence,
  LeadActivityKind,
  LeadCaptureMethod,
  LeadInformationField,
  LeadInformationOperation,
  LeadOwnerChangeVia,
} from './lead.constants';
import { LeadEntity } from './lead.entity';

export interface LeadInformationChange {
  field: LeadInformationField;
  operation: LeadInformationOperation;
  /** For additional-information entries: the stable entry id. */
  entryId?: string;
  /** The entry's staff-named label at the time; cleared by erasure. */
  label?: string;
}

/** A next action's identity and schedule at the moment of the event; never its text. */
export interface LeadNextActionFacts {
  actionId: string;
  dueAt: string | null;
  allDay: boolean;
  /** On a change: the schedule it replaced. */
  previousDueAt?: string | null;
  rescheduled?: boolean;
  textChanged?: boolean;
}

/** An outcome as recorded at close or correction: its label and whether a note existed. */
export interface LeadOutcomeFacts {
  outcomeLabel: string | null;
  hasNote: boolean;
}

/**
 * Non-content facts captured at the moment of the mutation, so later reports
 * read history instead of reconstructing it from current state. Never a copy
 * of a contact, note, entry value, next-action text or outcome note.
 */
export type LeadActivityDetails =
  | {
      captureMethod: LeadCaptureMethod;
      sourceLabel: string | null;
      /** For an accepted traveler request: which request became this lead. */
      travelerRequestId?: number;
    }
  | { changes: LeadInformationChange[] }
  | { via: LeadOwnerChangeVia }
  | LeadNextActionFacts
  | LeadOutcomeFacts;

/**
 * A durable, typed record of one successful lead mutation. Written in the same
 * transaction as the change it describes, so a failed or retried command can
 * never leave history that did not happen.
 *
 * `created_at` is the server's recording time; `occurredAt` is only set for a
 * staff-reported response, where the staff member says when it happened.
 */
@Entity()
@Index({ properties: ['lead', 'created_at'] })
export class LeadActivityEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  @ManyToOne(() => LeadEntity)
  lead: LeadEntity;

  @ManyToOne(() => UserEntity)
  actor: UserEntity;

  @Enum({ items: () => LeadActivityKind })
  kind: LeadActivityKind;

  @Enum({ items: () => LeadActivityEvidence })
  evidence: LeadActivityEvidence;

  /**
   * The client-generated key of the command that produced this activity — the
   * idempotency anchor. Absent on an activity a command produced as a side
   * effect (the automatic claim alongside a response). Kept after erasure, so
   * a stale retry finds an erased lead instead of recreating it.
   */
  @Property({ nullable: true })
  @Unique()
  requestKey?: string;

  /** Staff-reported time a response happened; only for recorded responses. */
  @Property({ type: 'timestamp', nullable: true })
  occurredAt?: Date;

  @ManyToOne(() => UserEntity, { nullable: true })
  previousOwner?: UserEntity;

  @ManyToOne(() => UserEntity, { nullable: true })
  newOwner?: UserEntity;

  @Property({ type: 'json', nullable: true })
  details?: LeadActivityDetails;
}
