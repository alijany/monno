import {
  FilterQuery,
  LockMode,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { TZDate } from '@date-fns/tz';
import { addDays, startOfDay } from 'date-fns';
import { randomUUID } from 'node:crypto';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyMemberService } from 'src/agency/agency.member.service';
import { AgencyNotifier } from 'src/agency/agency.notifier';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { NotificationEvent } from 'src/notification/notification.constants';
import { InvitationStatus } from 'src/roles/roles.entity';
import { UserEntity } from 'src/user/user.entity';
import {
  AssignLeadDto,
  CreateLeadDto,
  LeadActivityItem,
  LeadDetail,
  LeadListQueryDto,
  LeadListResponse,
  LeadOptionsResponse,
  LeadOutcomeDto,
  LeadPerson,
  LeadSummary,
  NextActionCommandDto,
  RecordLeadResponseDto,
  ReopenLeadDto,
  SetNextActionDto,
  UpdateLeadDto,
} from './dtos/lead.dto';
import {
  LEAD_DEFAULT_TIME_ZONE,
  LEAD_PAGE_SIZE,
  LEAD_RESPONSE_FUTURE_TOLERANCE_MS,
  LeadActivityEvidence,
  LeadActivityKind,
  LeadCaptureMethod,
  LeadInformationField,
  LeadInformationOperation,
  LeadFollowUpFilter,
  LeadOwnerChangeVia,
  LeadResponsibility,
  LeadStatus,
  LeadStatusFilter,
} from './lead.constants';
import {
  LeadActivityEntity,
  LeadInformationChange,
  LeadNextActionFacts,
  LeadOutcomeFacts,
} from './lead-activity.entity';
import { LeadEntity, LeadEntry } from './lead.entity';
import { TravelerRequestEntity } from './traveler-request.entity';

/** Accepted members by user id — who may be assigned, and whose ownership is live. */
type Directory = Map<number, UserEntity>;

type ScalarField =
  | LeadInformationField.TITLE
  | LeadInformationField.CONTACT_NAME
  | LeadInformationField.CONTACT_DETAILS
  | LeadInformationField.SOURCE_LABEL
  | LeadInformationField.NOTES;

const SCALAR_FIELDS: ScalarField[] = [
  LeadInformationField.TITLE,
  LeadInformationField.CONTACT_NAME,
  LeadInformationField.CONTACT_DETAILS,
  LeadInformationField.SOURCE_LABEL,
  LeadInformationField.NOTES,
];

const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

/** Work to run once a command's transaction has committed — never on a replay. */
export type AfterCommit = (task: () => Promise<void>) => void;

/** Labels compare without case or surrounding space, inside one lead. */
const labelKey = (label: string) => label.normalize('NFC').trim().toLowerCase();

/**
 * The agency lead workspace (docs/engine/e2-engagement-agent.md §2026-10
 * learning phase): manual capture, optional information, staff-reported
 * responses and responsibility.
 *
 * Every command is agency-scoped and idempotent on a client `requestKey`, and
 * writes its typed activity in the same transaction as the change. Commands on
 * an existing lead take a row lock first, which is what serialises competing
 * first-response claims so exactly one owner wins.
 *
 * `create` is the seam later capture paths call (public traveler-request
 * acceptance): same agency scoping, same idempotency, a different
 * `captureMethod`.
 *
 * Follow-up (next action, close/reopen, outcome) is internal work tracking:
 * nothing here sends to a customer or schedules a reminder.
 */
@Injectable()
export class LeadService {
  constructor(
    private readonly em: EntityManager,
    private readonly members: AgencyMemberService,
    private readonly notifier: AgencyNotifier,
  ) {}

  // --- reads ---

  async list(
    agencyId: number,
    viewerId: number,
    query: LeadListQueryDto,
  ): Promise<LeadListResponse> {
    const em = this.em.fork();
    const directory = await this.directory(agencyId);
    const where: FilterQuery<LeadEntity> = {
      agency: agencyId,
      erasedAt: null,
    };

    const q = query.q?.normalize('NFC').trim();
    if (q) {
      const contains = { $ilike: `%${escapeLike(q)}%` };
      where.$or = [
        { title: contains },
        { contactName: contains },
        { contactDetails: contains },
        { sourceLabel: contains },
      ];
    }

    const source = query.source?.normalize('NFC').trim();
    if (source) where.sourceLabel = source;

    if (query.status === LeadStatusFilter.OPEN) where.status = LeadStatus.OPEN;
    if (query.status === LeadStatusFilter.CLOSED) {
      where.status = LeadStatus.CLOSED;
    }

    // Due views are evaluated now, in the viewer's zone, and only ever over
    // open leads: a closed lead has no pending work, and an undated action is
    // never inferred overdue.
    const now = new Date();
    switch (query.followUp) {
      case LeadFollowUpFilter.OVERDUE:
        where.status = LeadStatus.OPEN;
        where.nextActionDueAt = { $lt: now };
        break;
      case LeadFollowUpFilter.DUE_TODAY:
        where.status = LeadStatus.OPEN;
        where.nextActionDueAt = {
          $gte: now,
          $lt: this.startOfTomorrow(now, query.tz ?? LEAD_DEFAULT_TIME_ZONE),
        };
        break;
      case LeadFollowUpFilter.NONE:
        where.nextActionId = null;
        break;
    }
    const byDue =
      query.followUp === LeadFollowUpFilter.OVERDUE ||
      query.followUp === LeadFollowUpFilter.DUE_TODAY;

    switch (query.responsibility) {
      case LeadResponsibility.MINE:
        where.owner = viewerId;
        break;
      case LeadResponsibility.UNASSIGNED:
        where.owner = null;
        break;
      case LeadResponsibility.UNAVAILABLE:
        where.owner = { $ne: null, $nin: [...directory.keys()] };
        break;
    }

    const [items, total] = await em.findAndCount(LeadEntity, where, {
      populate: ['owner'],
      orderBy: byDue
        ? { nextActionDueAt: 'ASC', id: 'ASC' }
        : { lastActivityAt: 'DESC', id: 'DESC' },
      limit: query.limit ?? LEAD_PAGE_SIZE,
      offset: query.offset ?? 0,
    });

    return {
      items: items.map((lead) => this.toSummary(lead, directory)),
      total,
    };
  }

  async detail(agencyId: number, leadId: number): Promise<LeadDetail> {
    const em = this.em.fork();
    const lead = await em.findOne(
      LeadEntity,
      { id: leadId, agency: agencyId, erasedAt: null },
      { populate: ['owner'] },
    );
    if (!lead) throw this.notFound(leadId);

    const [activities, directory, request] = await Promise.all([
      em.find(
        LeadActivityEntity,
        { lead: lead.id },
        {
          populate: ['actor', 'previousOwner', 'newOwner'],
          orderBy: { created_at: 'DESC', id: 'DESC' },
        },
      ),
      this.directory(agencyId),
      em.findOne(TravelerRequestEntity, {
        lead: lead.id,
        agency: agencyId,
        erasedAt: null,
      }),
    ]);

    return {
      ...this.toSummary(lead, directory),
      sourceRequest: request
        ? {
            id: request.id,
            tourId: request.tour?.id ?? null,
            tourTitle: request.tourTitle ?? null,
            submittedAt: request.created_at,
          }
        : null,
      contactDetails: lead.contactDetails ?? null,
      notes: lead.notes ?? null,
      outcomeNote: lead.outcomeNote ?? null,
      entries: lead.entries.map(({ id, label, value }) => ({
        id,
        label,
        value,
      })),
      activities: activities.map((activity) =>
        this.toActivity(activity, directory),
      ),
    };
  }

  async options(agencyId: number): Promise<LeadOptionsResponse> {
    const connection = this.em.getConnection();
    const [sources, entries, outcomes, directory] = await Promise.all([
      connection.execute<{ label: string }[]>(
        `select distinct source_label as label from lead_entity
          where agency_id = ? and erased_at is null and source_label is not null
          order by 1 limit 200`,
        [agencyId],
      ),
      connection.execute<{ label: string }[]>(
        `select distinct entry->>'label' as label
           from lead_entity lead
           cross join lateral jsonb_array_elements(lead.entries) entry
          where lead.agency_id = ? and lead.erased_at is null
          order by 1 limit 200`,
        [agencyId],
      ),
      // Only this agency's own words; no outcome presets exist anywhere.
      connection.execute<{ label: string }[]>(
        `select distinct outcome_label as label from lead_entity
          where agency_id = ? and erased_at is null and outcome_label is not null
          order by 1 limit 200`,
        [agencyId],
      ),
      this.directory(agencyId),
    ]);

    return {
      sourceLabels: sources.map((row) => row.label),
      entryLabels: entries.map((row) => row.label),
      outcomeLabels: outcomes.map((row) => row.label),
      assignees: [...directory.values()].map((user) =>
        this.toPerson(user, directory),
      ),
    };
  }

  // --- commands ---

  /** Returns the lead id; callers read the detail afterwards. */
  create(
    agency: AgencyEntity,
    actor: UserEntity,
    dto: CreateLeadDto,
  ): Promise<number> {
    return this.runCommand(
      agency.id,
      dto.requestKey,
      LeadActivityKind.CREATED,
      null,
      (em, _lead, afterCommit) =>
        this.buildLead(em, agency.id, actor, dto, afterCommit, {
          captureMethod: LeadCaptureMethod.MANUAL,
        }),
    );
  }

  /**
   * The creation step without its own transaction, for a caller that must
   * create the lead atomically with its own change — accepting a traveler
   * request locks the request, builds the lead here and links both before one
   * commit. The caller owns idempotency (the request's state) and flushing;
   * `afterCommit` tasks must run only once that commit succeeded.
   */
  async buildLead(
    em: EntityManager,
    agencyId: number,
    actor: UserEntity,
    dto: CreateLeadDto,
    afterCommit: AfterCommit,
    {
      captureMethod,
      travelerRequestId,
    }: { captureMethod: LeadCaptureMethod; travelerRequestId?: number },
  ): Promise<LeadEntity> {
    const owner = dto.ownerUserId
      ? await this.assigneeOrThrow(em, agencyId, dto.ownerUserId)
      : undefined;
    const now = new Date();
    const sourceLabel = dto.sourceLabel || undefined;

    const lead = em.create(LeadEntity, {
      agency: em.getReference(AgencyEntity, agencyId),
      captureMethod,
      title: dto.title,
      contactName: dto.contactName || undefined,
      contactDetails: dto.contactDetails || undefined,
      sourceLabel,
      notes: dto.notes || undefined,
      entries: this.newEntries(dto.entries ?? []),
      lastActivityAt: now,
      lastActivityKind: LeadActivityKind.CREATED,
    });

    this.record(em, lead, actor, LeadActivityKind.CREATED, {
      requestKey: dto.requestKey,
      details: {
        captureMethod,
        sourceLabel: sourceLabel ?? null,
        ...(travelerRequestId ? { travelerRequestId } : {}),
      },
    });

    // Creating is never a claim; only an explicit choice assigns here.
    if (owner) {
      lead.owner = owner;
      lead.ownerDecisionExplicit = true;
      this.record(em, lead, actor, LeadActivityKind.OWNER_CHANGED, {
        newOwner: owner,
        details: { via: LeadOwnerChangeVia.EXPLICIT },
      });
      if (owner.id !== actor.id) {
        afterCommit(() => this.notifyAssigned(agencyId, lead, owner.id, actor));
      }
    }

    return lead;
  }

  update(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: UpdateLeadDto,
  ): Promise<number> {
    return this.runCommand(
      agencyId,
      dto.requestKey,
      LeadActivityKind.INFORMATION_CHANGED,
      leadId,
      async (em, lead) => {
        const changes: LeadInformationChange[] = [];

        for (const field of SCALAR_FIELDS) {
          if (dto[field] === undefined) continue;
          const next = dto[field] || null;
          const previous = lead[field] || null;
          if (next === previous) continue;

          changes.push({
            field,
            operation: !previous
              ? LeadInformationOperation.SET
              : !next
              ? LeadInformationOperation.CLEARED
              : LeadInformationOperation.CHANGED,
          });
          lead[field] = next;
        }

        if (dto.entries) {
          const { entries, changes: entryChanges } = this.diffEntries(
            lead.entries,
            dto.entries,
          );
          changes.push(...entryChanges);
          lead.entries = entries;
        }

        // Nothing changed: no activity, so history only says what happened.
        if (!changes.length) return lead;

        this.record(em, lead, actor, LeadActivityKind.INFORMATION_CHANGED, {
          requestKey: dto.requestKey,
          details: { changes },
        });
        return lead;
      },
    );
  }

  /**
   * "I responded": the staff member's report of contact made elsewhere. Sends
   * nothing. Claims the lead for the reporter only while nobody owns it and no
   * one has explicitly decided its responsibility.
   */
  recordResponse(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: RecordLeadResponseDto,
  ): Promise<number> {
    const occurredAt = dto.occurredAt ? new Date(dto.occurredAt) : undefined;
    if (
      occurredAt &&
      occurredAt.getTime() > Date.now() + LEAD_RESPONSE_FUTURE_TOLERANCE_MS
    ) {
      throw new CodedBadRequestException(
        'lead.response.future_time',
        'A response cannot be reported as happening in the future.',
      );
    }

    return this.runCommand(
      agencyId,
      dto.requestKey,
      LeadActivityKind.RESPONSE_RECORDED,
      leadId,
      async (em, lead) => {
        this.record(em, lead, actor, LeadActivityKind.RESPONSE_RECORDED, {
          requestKey: dto.requestKey,
          evidence: LeadActivityEvidence.STAFF_REPORTED,
          occurredAt,
        });

        if (!lead.owner && !lead.ownerDecisionExplicit) {
          const owner = em.getReference(UserEntity, actor.id);
          lead.owner = owner;
          this.record(em, lead, actor, LeadActivityKind.OWNER_CHANGED, {
            newOwner: owner,
            details: { via: LeadOwnerChangeVia.RESPONSE },
          });
        }

        return lead;
      },
    );
  }

  /** Explicit assignment or clear. Outranks any later automatic claim. */
  assign(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: AssignLeadDto,
  ): Promise<number> {
    return this.runCommand(
      agencyId,
      dto.requestKey,
      LeadActivityKind.OWNER_CHANGED,
      leadId,
      async (em, lead, afterCommit) => {
        const target =
          dto.ownerUserId === null
            ? null
            : await this.assigneeOrThrow(em, agencyId, dto.ownerUserId);

        if ((lead.owner?.id ?? null) === (target?.id ?? null)) return lead;

        const previous = lead.owner ?? undefined;
        lead.owner = target;
        lead.ownerDecisionExplicit = true;
        this.record(em, lead, actor, LeadActivityKind.OWNER_CHANGED, {
          requestKey: dto.requestKey,
          previousOwner: previous,
          newOwner: target ?? undefined,
          details: { via: LeadOwnerChangeVia.EXPLICIT },
        });
        // Only a real transfer to someone else earns an alert: a self-claim,
        // a clear, a no-op and a replayed retry never reach this line.
        if (target && target.id !== actor.id) {
          afterCommit(() =>
            this.notifyAssigned(agencyId, lead, target.id, actor),
          );
        }
        return lead;
      },
    );
  }

  // --- follow-up ---

  /**
   * Set a next action where there is none, or edit the current one in place
   * (text or schedule). The form names the action it was opened on; any other
   * current state is refused rather than overwritten.
   */
  setNextAction(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: SetNextActionDto,
  ): Promise<number> {
    return this.runCommand(
      agencyId,
      dto.requestKey,
      [LeadActivityKind.NEXT_ACTION_SET, LeadActivityKind.NEXT_ACTION_CHANGED],
      leadId,
      async (em, lead) => {
        this.assertOpen(lead);
        const dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
        const allDay = !!dueAt && !!dto.allDay;

        if (!lead.nextActionId) {
          if (dto.actionId) throw this.staleAction();
          lead.nextActionId = randomUUID();
          lead.nextActionText = dto.text;
          lead.nextActionDueAt = dueAt;
          lead.nextActionAllDay = allDay;
          this.record(em, lead, actor, LeadActivityKind.NEXT_ACTION_SET, {
            requestKey: dto.requestKey,
            details: this.actionFacts(lead),
          });
          return lead;
        }

        if (dto.actionId !== lead.nextActionId) throw this.staleAction();
        const previousDueAt = lead.nextActionDueAt ?? null;
        const rescheduled =
          (previousDueAt?.getTime() ?? null) !== (dueAt?.getTime() ?? null) ||
          !!lead.nextActionAllDay !== allDay;
        const textChanged = lead.nextActionText !== dto.text;
        if (!rescheduled && !textChanged) return lead;

        lead.nextActionText = dto.text;
        lead.nextActionDueAt = dueAt;
        lead.nextActionAllDay = allDay;
        this.record(em, lead, actor, LeadActivityKind.NEXT_ACTION_CHANGED, {
          requestKey: dto.requestKey,
          details: {
            ...this.actionFacts(lead),
            previousDueAt: previousDueAt?.toISOString() ?? null,
            rescheduled,
            textChanged,
          },
        });
        return lead;
      },
    );
  }

  completeNextAction(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: NextActionCommandDto,
  ): Promise<number> {
    return this.endNextAction(
      agencyId,
      actor,
      leadId,
      dto,
      LeadActivityKind.NEXT_ACTION_COMPLETED,
    );
  }

  /** Removing an action is not doing it; history says which happened. */
  clearNextAction(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: NextActionCommandDto,
  ): Promise<number> {
    return this.endNextAction(
      agencyId,
      actor,
      leadId,
      dto,
      LeadActivityKind.NEXT_ACTION_CLEARED,
    );
  }

  /**
   * Close with an optional outcome in the agency's words. Any pending next
   * action is cancelled with its own event; nothing implies a sale.
   */
  close(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: LeadOutcomeDto,
  ): Promise<number> {
    return this.runCommand(
      agencyId,
      dto.requestKey,
      LeadActivityKind.CLOSED,
      leadId,
      async (em, lead) => {
        if (lead.status === LeadStatus.CLOSED) {
          throw new CodedConflictException(
            'lead.already_closed',
            'This lead is already closed.',
          );
        }

        if (lead.nextActionId) {
          this.record(em, lead, actor, LeadActivityKind.NEXT_ACTION_CANCELLED, {
            details: this.actionFacts(lead),
          });
          this.removeNextAction(lead);
        }

        lead.status = LeadStatus.CLOSED;
        lead.closedAt = new Date();
        lead.outcomeLabel = dto.outcomeLabel || null;
        lead.outcomeNote = dto.outcomeNote || null;
        this.record(em, lead, actor, LeadActivityKind.CLOSED, {
          requestKey: dto.requestKey,
          details: this.outcomeFacts(lead),
        });
        return lead;
      },
    );
  }

  /** Reversible. The cancelled next action stays cancelled. */
  reopen(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: ReopenLeadDto,
  ): Promise<number> {
    return this.runCommand(
      agencyId,
      dto.requestKey,
      LeadActivityKind.REOPENED,
      leadId,
      async (em, lead) => {
        if (lead.status === LeadStatus.OPEN) return lead;
        lead.status = LeadStatus.OPEN;
        lead.closedAt = null;
        this.record(em, lead, actor, LeadActivityKind.REOPENED, {
          requestKey: dto.requestKey,
        });
        return lead;
      },
    );
  }

  /**
   * Correct the current outcome of a closed lead. Its own event kind, so a
   * report can tell the outcome recorded at close from later corrections.
   */
  correctOutcome(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: LeadOutcomeDto,
  ): Promise<number> {
    return this.runCommand(
      agencyId,
      dto.requestKey,
      LeadActivityKind.OUTCOME_CORRECTED,
      leadId,
      async (em, lead) => {
        if (lead.status !== LeadStatus.CLOSED) {
          throw new CodedConflictException(
            'lead.not_closed',
            'Only a closed lead has an outcome to correct.',
          );
        }
        const outcomeLabel = dto.outcomeLabel || null;
        const outcomeNote = dto.outcomeNote || null;
        if (
          (lead.outcomeLabel ?? null) === outcomeLabel &&
          (lead.outcomeNote ?? null) === outcomeNote
        ) {
          return lead;
        }
        lead.outcomeLabel = outcomeLabel;
        lead.outcomeNote = outcomeNote;
        this.record(em, lead, actor, LeadActivityKind.OUTCOME_CORRECTED, {
          requestKey: dto.requestKey,
          details: this.outcomeFacts(lead),
        });
        return lead;
      },
    );
  }

  private endNextAction(
    agencyId: number,
    actor: UserEntity,
    leadId: number,
    dto: NextActionCommandDto,
    kind:
      | LeadActivityKind.NEXT_ACTION_COMPLETED
      | LeadActivityKind.NEXT_ACTION_CLEARED,
  ): Promise<number> {
    return this.runCommand(
      agencyId,
      dto.requestKey,
      kind,
      leadId,
      async (em, lead) => {
        if (!lead.nextActionId || lead.nextActionId !== dto.actionId) {
          throw this.staleAction();
        }
        this.record(em, lead, actor, kind, {
          requestKey: dto.requestKey,
          details: this.actionFacts(lead),
        });
        this.removeNextAction(lead);
        return lead;
      },
    );
  }

  private assertOpen(lead: LeadEntity): void {
    if (lead.status === LeadStatus.CLOSED) {
      throw new CodedConflictException(
        'lead.closed',
        'Reopen this lead before planning its next action.',
      );
    }
  }

  private staleAction() {
    return new CodedConflictException(
      'lead.next_action.stale',
      'The next action changed since it was opened. Reload and try again.',
    );
  }

  private removeNextAction(lead: LeadEntity): void {
    lead.nextActionId = null;
    lead.nextActionText = null;
    lead.nextActionDueAt = null;
    lead.nextActionAllDay = false;
  }

  /** Identity and schedule only — the action text never enters history. */
  private actionFacts(lead: LeadEntity): LeadNextActionFacts {
    return {
      actionId: lead.nextActionId,
      dueAt: lead.nextActionDueAt?.toISOString() ?? null,
      allDay: !!lead.nextActionAllDay,
    };
  }

  /** The label and whether a note existed — never the note itself. */
  private outcomeFacts(lead: LeadEntity): LeadOutcomeFacts {
    return {
      outcomeLabel: lead.outcomeLabel ?? null,
      hasNote: !!lead.outcomeNote,
    };
  }

  /** The instant the viewer's next day begins, in their own zone. */
  private startOfTomorrow(now: Date, timeZone: string): Date {
    return new Date(
      startOfDay(addDays(TZDate.tz(timeZone, now.getTime()), 1)).getTime(),
    );
  }

  /**
   * One in-app alert to the person who was given the lead. The title rides in
   * metadata so the panel can render it in the reader's language, and so
   * erasure can remove it; the stored English fallback never names the lead.
   */
  private notifyAssigned(
    agencyId: number,
    lead: LeadEntity,
    recipientId: number,
    actor: UserEntity,
  ): Promise<void> {
    return this.notifier.notifyUser(
      this.em.getReference(UserEntity, recipientId),
      NotificationEvent.LEAD_ASSIGNED,
      {
        message: 'A lead was assigned to you.',
        link: `/dashboard/leads/${lead.id}`,
        metadata: {
          agencyId,
          leadId: lead.id,
          leadTitle: lead.title,
          actorName: actor.name || actor.phone || actor.email || '',
        },
      },
    );
  }

  // --- command machinery ---

  /**
   * One transaction per command: lock the lead (when there is one), answer a
   * repeated key from its first result, otherwise mutate and flush.
   *
   * The replay check runs *after* the lock, so a concurrent duplicate waits
   * for the first attempt and then sees its committed activity. Two duplicate
   * creates have no row to lock; the unique `requestKey` refuses the second
   * insert, and the fallback below answers it from the winner.
   */
  private async runCommand(
    agencyId: number,
    requestKey: string,
    kind: LeadActivityKind | LeadActivityKind[],
    leadId: number | null,
    mutate: (
      em: EntityManager,
      lead: LeadEntity | null,
      afterCommit: AfterCommit,
    ) => Promise<LeadEntity>,
  ): Promise<number> {
    const kinds = Array.isArray(kind) ? kind : [kind];
    const tasks: (() => Promise<void>)[] = [];
    const id = await this.transact(
      agencyId,
      requestKey,
      kinds,
      leadId,
      (em, lead) => mutate(em, lead, (task) => tasks.push(task)),
    );
    // After commit, so an alert never announces a change that rolled back; a
    // replayed key returned before `mutate`, so it queued nothing.
    for (const task of tasks) await task();
    return id;
  }

  private async transact(
    agencyId: number,
    requestKey: string,
    kinds: LeadActivityKind[],
    leadId: number | null,
    mutate: (em: EntityManager, lead: LeadEntity | null) => Promise<LeadEntity>,
  ): Promise<number> {
    try {
      return await this.em.transactional(async (em) => {
        const lead =
          leadId === null
            ? null
            : await this.lockReadable(em, agencyId, leadId);

        const replayed = await this.findReplay(
          em,
          agencyId,
          requestKey,
          kinds,
          leadId,
        );
        if (replayed !== null) return replayed;

        const result = await mutate(em, lead);
        await em.flush();
        return result.id;
      });
    } catch (error) {
      if (!(error instanceof UniqueConstraintViolationException)) throw error;
      const replayed = await this.findReplay(
        this.em.fork(),
        agencyId,
        requestKey,
        kinds,
        leadId,
      );
      if (replayed === null) throw error;
      return replayed;
    }
  }

  private async lockReadable(
    em: EntityManager,
    agencyId: number,
    leadId: number,
  ): Promise<LeadEntity> {
    const lead = await em.findOne(
      LeadEntity,
      { id: leadId, agency: agencyId, erasedAt: null },
      // No populate: after waiting on the lock, Postgres re-reads only the
      // locked row, so a joined owner would come back as it was *before* the
      // wait — and a second first-response claim would see no owner. The FK
      // column on the locked row is current; `owner` stays a reference.
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
    if (!lead) throw this.notFound(leadId);
    return lead;
  }

  /**
   * The lead id a key already produced, or null when the key is new. A key
   * reused for a different agency, lead or command is refused rather than
   * answered with someone else's result; a key whose lead was erased reads as
   * not found, so a stale retry can never bring the record back.
   */
  private async findReplay(
    em: EntityManager,
    agencyId: number,
    requestKey: string,
    kinds: LeadActivityKind[],
    leadId: number | null,
  ): Promise<number | null> {
    const prior = await em.findOne(
      LeadActivityEntity,
      { requestKey },
      { populate: ['lead'], refresh: true },
    );
    if (!prior) return null;

    if (
      prior.agency.id !== agencyId ||
      !kinds.includes(prior.kind) ||
      (leadId !== null && prior.lead.id !== leadId)
    ) {
      throw new CodedConflictException(
        'lead.request_conflict',
        'This request key was already used for a different action.',
      );
    }
    if (prior.lead.erasedAt) throw this.notFound(prior.lead.id);

    return prior.lead.id;
  }

  private record(
    em: EntityManager,
    lead: LeadEntity,
    actor: UserEntity,
    kind: LeadActivityKind,
    fields: Partial<
      Pick<
        LeadActivityEntity,
        | 'requestKey'
        | 'evidence'
        | 'occurredAt'
        | 'previousOwner'
        | 'newOwner'
        | 'details'
      >
    > = {},
  ): void {
    const now = new Date();
    em.persist(
      em.create(LeadActivityEntity, {
        agency: lead.agency,
        lead,
        actor: em.getReference(UserEntity, actor.id),
        kind,
        evidence: LeadActivityEvidence.STAFF_ACTION,
        ...fields,
      }),
    );
    lead.lastActivityAt = now;
    lead.lastActivityKind = kind;
  }

  /** Only accepted members of this agency can be newly assigned. */
  private async assigneeOrThrow(
    em: EntityManager,
    agencyId: number,
    userId: number,
  ): Promise<UserEntity> {
    const role = await this.members.getUserRole(userId, agencyId);
    if (!role) {
      throw new CodedBadRequestException(
        'lead.assignee.not_member',
        'Leads can only be assigned to accepted members of this agency.',
      );
    }
    return em.getReference(UserEntity, userId);
  }

  private newEntries(input: { label: string; value: string }[]): LeadEntry[] {
    this.assertDistinctLabels(input);
    return input.map(({ label, value }) => ({
      id: randomUUID(),
      label,
      value,
    }));
  }

  /**
   * The submitted list is the whole new list. Identity rides on `id`, so a
   * renamed entry is the same entry; an id this lead does not hold is refused
   * rather than silently re-created — the form was opened before a colleague
   * removed it.
   */
  private diffEntries(
    current: LeadEntry[],
    input: { id?: string; label: string; value: string }[],
  ): { entries: LeadEntry[]; changes: LeadInformationChange[] } {
    this.assertDistinctLabels(input);
    const existing = new Map(current.map((entry) => [entry.id, entry]));
    const seen = new Set<string>();
    const changes: LeadInformationChange[] = [];
    const entries: LeadEntry[] = [];

    for (const item of input) {
      if (item.id && (!existing.has(item.id) || seen.has(item.id))) {
        throw new CodedConflictException(
          'lead.entry.stale',
          'This information changed since it was opened. Reload and try again.',
        );
      }

      const id = item.id ?? randomUUID();
      seen.add(id);
      entries.push({ id, label: item.label, value: item.value });

      const previous = existing.get(id);
      const change = {
        field: LeadInformationField.ENTRY,
        entryId: id,
        label: item.label,
      };
      if (!previous) {
        changes.push({ ...change, operation: LeadInformationOperation.ADDED });
        continue;
      }
      if (previous.label !== item.label) {
        changes.push({
          ...change,
          operation: LeadInformationOperation.RENAMED,
        });
      }
      if (previous.value !== item.value) {
        changes.push({
          ...change,
          operation: LeadInformationOperation.VALUE_CHANGED,
        });
      }
    }

    for (const previous of current) {
      if (seen.has(previous.id)) continue;
      changes.push({
        field: LeadInformationField.ENTRY,
        entryId: previous.id,
        label: previous.label,
        operation: LeadInformationOperation.REMOVED,
      });
    }

    return { entries, changes };
  }

  private assertDistinctLabels(input: { label: string }[]): void {
    const labels = input.map((entry) => labelKey(entry.label));
    if (new Set(labels).size !== labels.length) {
      throw new CodedBadRequestException(
        'lead.entry.duplicate_label',
        'Each piece of additional information needs its own name.',
      );
    }
  }

  private async directory(agencyId: number): Promise<Directory> {
    const memberships = await this.members.listMembers(agencyId);
    return new Map(
      memberships
        .filter(
          (membership) =>
            membership.invitationStatus === InvitationStatus.ACCEPTED,
        )
        .map((membership) => [membership.user.id, membership.user]),
    );
  }

  // --- presenters ---

  private toPerson(user: UserEntity, directory: Directory): LeadPerson {
    return {
      userId: user.id,
      name: user.name || user.phone || user.email || '',
      available: directory.has(user.id),
    };
  }

  private toSummary(lead: LeadEntity, directory: Directory): LeadSummary {
    return {
      id: lead.id,
      title: lead.title,
      status: lead.status,
      closedAt: lead.closedAt ?? null,
      outcomeLabel: lead.outcomeLabel ?? null,
      nextAction: lead.nextActionId
        ? {
            id: lead.nextActionId,
            text: lead.nextActionText,
            dueAt: lead.nextActionDueAt ?? null,
            allDay: lead.nextActionAllDay,
          }
        : null,
      captureMethod: lead.captureMethod,
      sourceLabel: lead.sourceLabel ?? null,
      contactName: lead.contactName ?? null,
      owner: lead.owner ? this.toPerson(lead.owner, directory) : null,
      lastActivityAt: lead.lastActivityAt,
      lastActivityKind: lead.lastActivityKind,
      createdAt: lead.created_at,
    };
  }

  private toActivity(
    activity: LeadActivityEntity,
    directory: Directory,
  ): LeadActivityItem {
    // Each kind stores one shape; reading them through one optional view keeps
    // the presenter free of a per-kind switch.
    const details = (activity.details ?? {}) as {
      via?: LeadOwnerChangeVia;
      captureMethod?: LeadCaptureMethod;
      sourceLabel?: string | null;
      changes?: LeadInformationChange[];
    } & Partial<LeadNextActionFacts> &
      Partial<LeadOutcomeFacts>;
    return {
      id: activity.id,
      kind: activity.kind,
      evidence: activity.evidence,
      actor: this.toPerson(activity.actor, directory),
      recordedAt: activity.created_at,
      occurredAt: activity.occurredAt ?? null,
      previousOwner: activity.previousOwner
        ? this.toPerson(activity.previousOwner, directory)
        : null,
      newOwner: activity.newOwner
        ? this.toPerson(activity.newOwner, directory)
        : null,
      via: details.via ?? null,
      captureMethod: details.captureMethod ?? null,
      sourceLabel: details.sourceLabel ?? null,
      changes: details.changes ?? [],
      actionId: details.actionId ?? null,
      dueAt: details.dueAt ?? null,
      allDay: details.allDay ?? false,
      previousDueAt: details.previousDueAt ?? null,
      rescheduled: details.rescheduled ?? false,
      textChanged: details.textChanged ?? false,
      outcomeLabel: details.outcomeLabel ?? null,
      hasNote: details.hasNote ?? false,
    };
  }

  private notFound(id: number) {
    return new CodedNotFoundException(
      'lead.not_found',
      `Lead ${id} not found`,
      {
        id,
      },
    );
  }
}
