import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import { AGENCY_ROLES } from 'src/roles/roles.constants';
import { InvitationStatus } from 'src/roles/roles.entity';
import {
  LeadReport,
  LeadReportAgencyRow,
  LeadReportCoverage,
  LeadReportCreations,
  LeadReportCurrent,
  LeadReportFollowUp,
  LeadReportOutcomeRow,
  LeadReportQueryDto,
  LeadReportRequests,
  LeadReportSourceRow,
} from './dtos/lead-report.dto';
import {
  LeadActivityKind,
  LeadCaptureMethod,
  LeadStatus,
} from './lead.constants';
import {
  TravelerRequestStatus,
  TravelerRequestTransitionKind,
} from './traveler-request.constants';

/** A year and a day, so "the same period last year" still fits. */
const MAX_RANGE_MS = 367 * 24 * 60 * 60 * 1000;

export interface LeadReportScope {
  /** Null only for the platform-wide admin view. */
  agencyId: number | null;
  captureMethod: LeadCaptureMethod | null;
  source: string | null;
}

type Count = string | number;

interface ActivityRow {
  agency_id: number;
  manual_created: Count;
  request_created: Count;
  responses_recorded: Count;
  leads_with_activity: Count;
  next_actions_completed: Count;
  next_actions_rescheduled: Count;
  next_actions_cleared: Count;
  next_actions_cancelled: Count;
  closed: Count;
  reopened: Count;
}

interface RequestRow {
  agency_id: number;
  submitted: Count;
  accepted: Count;
  rejected: Count;
  restored: Count;
}

interface PendingRow {
  agency_id: number;
  pending: Count;
}

interface CurrentRow {
  agency_id: number;
  open_leads: Count;
  unassigned: Count;
  unavailable_owner: Count;
  overdue: Count;
}

const n = (value: Count | undefined) => Number(value ?? 0);

/**
 * First-launch learning report (docs/engine/e2-engagement-agent.md
 * §First-launch measurement): one aggregate for the agency's own report tab
 * and the platform's admin report, so the two can never disagree at the same
 * scope.
 *
 * Every count reads recorded history — lead activities and traveler-request
 * transitions — never today's record state, so editing a source, correcting
 * an outcome or reopening a lead cannot rewrite a past period. Erased leads
 * and requests are left out entirely. Nothing here returns a contact, a
 * request message, a note or an additional-information value.
 *
 * Kept deliberately apart: a submitted request, a decision on a request, and
 * a lead creation. Accepting a request is one decision and one lead creation;
 * neither is counted twice and neither is a response or a sale.
 */
@Injectable()
export class LeadReportService {
  constructor(private readonly em: EntityManager) {}

  async report(
    scope: LeadReportScope,
    query: LeadReportQueryDto,
    { perAgency = false }: { perAgency?: boolean } = {},
  ): Promise<LeadReport> {
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (!(from < to) || to.getTime() - from.getTime() > MAX_RANGE_MS) {
      throw new CodedBadRequestException(
        'lead_report.range_invalid',
        'The report period must start before it ends and span at most a year.',
      );
    }

    const now = new Date();
    const single = scope.agencyId !== null;
    // Requests carry no staff-typed source label and are never manual, so a
    // filter on either excludes them rather than finding zero.
    const requestsInScope =
      !scope.source && scope.captureMethod !== LeadCaptureMethod.MANUAL;

    const [coverage, activity, requests, current, pending] = await Promise.all([
      this.coverage(from, to),
      this.activityRows(scope, from, to),
      requestsInScope
        ? this.requestRows(scope, from, to)
        : Promise.resolve<RequestRow[]>([]),
      this.currentRows(scope, now),
      requestsInScope
        ? this.pendingRows(scope)
        : Promise.resolve<PendingRow[]>([]),
    ]);
    const [sources, outcomes, sourceOptions] = single
      ? await Promise.all([
          this.sourceRows(scope, from, to),
          this.outcomeRows(scope, from, to),
          this.sourceOptions(scope.agencyId!),
        ])
      : [null, null, null];

    const leadsObserved = coverage.leads.state !== 'unobserved';
    const requestsObserved =
      requestsInScope && coverage.requests.state !== 'unobserved';

    const byAgency = <Row extends { agency_id: number }>(rows: Row[]) =>
      new Map<number, Row>(rows.map((row) => [row.agency_id, row]));
    const activityBy = byAgency(activity);
    const requestBy = byAgency(requests);
    const currentBy = byAgency(current);
    const pendingBy = new Map<number, number>(
      pending.map((row) => [row.agency_id, n(row.pending)]),
    );

    const toRequests = (rows: RequestRow[]): LeadReportRequests | null =>
      requestsObserved
        ? {
            submitted: sum(rows, 'submitted'),
            accepted: sum(rows, 'accepted'),
            rejected: sum(rows, 'rejected'),
            restored: sum(rows, 'restored'),
          }
        : null;
    const toCreations = (rows: ActivityRow[]): LeadReportCreations | null =>
      leadsObserved
        ? {
            manual:
              scope.captureMethod === LeadCaptureMethod.TRAVELER_REQUEST
                ? null
                : sum(rows, 'manual_created'),
            travelerRequest:
              scope.captureMethod === LeadCaptureMethod.MANUAL
                ? null
                : sum(rows, 'request_created'),
          }
        : null;
    const toFollowUp = (rows: ActivityRow[]): LeadReportFollowUp | null =>
      leadsObserved
        ? {
            responsesRecorded: sum(rows, 'responses_recorded'),
            leadsWithActivity: sum(rows, 'leads_with_activity'),
            nextActionsCompleted: sum(rows, 'next_actions_completed'),
            nextActionsRescheduled: sum(rows, 'next_actions_rescheduled'),
            nextActionsCleared: sum(rows, 'next_actions_cleared'),
            nextActionsCancelled: sum(rows, 'next_actions_cancelled'),
            closed: sum(rows, 'closed'),
            reopened: sum(rows, 'reopened'),
          }
        : null;
    const toCurrent = (
      rows: CurrentRow[],
      pendingRequests: number,
    ): LeadReportCurrent => ({
      pendingRequests: requestsInScope ? pendingRequests : null,
      openLeads: sum(rows, 'open_leads'),
      unassigned: sum(rows, 'unassigned'),
      unavailableOwner: sum(rows, 'unavailable_owner'),
      overdue: sum(rows, 'overdue'),
    });

    const report: LeadReport = {
      from,
      to,
      generatedAt: now,
      filters: {
        agencyId: scope.agencyId,
        captureMethod: scope.captureMethod,
        source: scope.source,
      },
      coverage,
      requests: toRequests(requests),
      creations: toCreations(activity),
      followUp: toFollowUp(activity),
      current: toCurrent(
        current,
        [...pendingBy.values()].reduce((total, value) => total + value, 0),
      ),
      sources: sources && leadsObserved ? sources : null,
      outcomes: outcomes && leadsObserved ? outcomes : null,
      sourceOptions,
    };

    if (perAgency && !single) {
      const ids = new Set([
        ...activityBy.keys(),
        ...requestBy.keys(),
        ...currentBy.keys(),
        ...pendingBy.keys(),
      ]);
      const agencies = ids.size
        ? await this.em
            .fork()
            .find(
              AgencyEntity,
              { id: { $in: [...ids] } },
              { fields: ['id', 'name'] },
            )
        : [];
      const names = new Map(agencies.map((agency) => [agency.id, agency.name]));
      report.agencies = [...ids]
        .map((id): LeadReportAgencyRow => {
          const rows = activityBy.has(id) ? [activityBy.get(id)!] : [];
          return {
            agencyId: id,
            agencyName: names.get(id) ?? '',
            requests: toRequests(requestBy.has(id) ? [requestBy.get(id)!] : []),
            creations: toCreations(rows),
            responsesRecorded: leadsObserved
              ? sum(rows, 'responses_recorded')
              : null,
            current: toCurrent(
              currentBy.has(id) ? [currentBy.get(id)!] : [],
              pendingBy.get(id) ?? 0,
            ),
          };
        })
        .sort((a, b) => a.agencyName.localeCompare(b.agencyName));
    }

    return report;
  }

  // --- coverage ---

  /**
   * The earliest evidence the platform holds for each stream. Recording
   * starts with the first mutation, so before that point a period has no
   * record at all — shown as unavailable, never as zero, and never
   * reconstructed from current state.
   */
  private async coverage(
    from: Date,
    to: Date,
  ): Promise<{ requests: LeadReportCoverage; leads: LeadReportCoverage }> {
    const [row] = await this.em
      .getConnection()
      .execute<{ leads_from: Date | null; requests_from: Date | null }[]>(
        `select (select min(created_at) from lead_activity_entity) as leads_from,
              (select min(created_at) from traveler_request_transition_entity) as requests_from`,
      );
    const state = (observedFrom: Date | null): LeadReportCoverage => {
      const start = observedFrom ? new Date(observedFrom) : null;
      return {
        observedFrom: start,
        state:
          !start || start >= to
            ? 'unobserved'
            : start > from
            ? 'partial'
            : 'complete',
      };
    };
    return {
      leads: state(row?.leads_from ?? null),
      requests: state(row?.requests_from ?? null),
    };
  }

  // --- leads ---

  /**
   * The lead scope. `created` is each lead's own creation activity, which
   * holds the source label as it was recorded then — a later edit of the
   * lead's label changes the workspace, not the report.
   */
  private leadScope(scope: LeadReportScope) {
    const where = ['l.erased_at is null'];
    const params: unknown[] = [];
    if (scope.agencyId !== null) {
      where.push('l.agency_id = ?');
      params.push(scope.agencyId);
    }
    if (scope.captureMethod) {
      where.push('l.capture_method = ?');
      params.push(scope.captureMethod);
    }
    if (scope.source) {
      where.push(`created.details->>'sourceLabel' = ?`);
      params.push(scope.source);
    }
    return {
      from: `lead_entity l
        join lead_activity_entity created
          on created.lead_id = l.id and created.kind = '${LeadActivityKind.CREATED}'`,
      where: where.join(' and '),
      params,
    };
  }

  private activityRows(scope: LeadReportScope, from: Date, to: Date) {
    const lead = this.leadScope(scope);
    const kind = (value: LeadActivityKind) =>
      `count(*) filter (where a.kind = '${value}')`;
    return this.em.getConnection().execute<ActivityRow[]>(
      `select l.agency_id,
              count(*) filter (where a.kind = '${LeadActivityKind.CREATED}'
                and l.capture_method = '${
                  LeadCaptureMethod.MANUAL
                }') as manual_created,
              count(*) filter (where a.kind = '${LeadActivityKind.CREATED}'
                and l.capture_method = '${
                  LeadCaptureMethod.TRAVELER_REQUEST
                }') as request_created,
              ${kind(LeadActivityKind.RESPONSE_RECORDED)} as responses_recorded,
              count(distinct a.lead_id) as leads_with_activity,
              ${kind(
                LeadActivityKind.NEXT_ACTION_COMPLETED,
              )} as next_actions_completed,
              count(*) filter (where a.kind = '${
                LeadActivityKind.NEXT_ACTION_CHANGED
              }'
                and (a.details->>'rescheduled')::boolean) as next_actions_rescheduled,
              ${kind(
                LeadActivityKind.NEXT_ACTION_CLEARED,
              )} as next_actions_cleared,
              ${kind(
                LeadActivityKind.NEXT_ACTION_CANCELLED,
              )} as next_actions_cancelled,
              ${kind(LeadActivityKind.CLOSED)} as closed,
              ${kind(LeadActivityKind.REOPENED)} as reopened
         from ${lead.from}
         join lead_activity_entity a on a.lead_id = l.id
        where ${lead.where} and a.created_at >= ? and a.created_at < ?
        group by l.agency_id`,
      [...lead.params, from, to],
    );
  }

  private async sourceRows(
    scope: LeadReportScope,
    from: Date,
    to: Date,
  ): Promise<LeadReportSourceRow[]> {
    const lead = this.leadScope(scope);
    const rows = await this.em.getConnection().execute<
      {
        capture_method: LeadCaptureMethod;
        label: string | null;
        created: Count;
      }[]
    >(
      `select l.capture_method, created.details->>'sourceLabel' as label,
              count(*) as created
         from ${lead.from}
        where ${lead.where} and created.created_at >= ? and created.created_at < ?
        group by 1, 2
        order by 3 desc, 1, 2 nulls last`,
      [...lead.params, from, to],
    );
    return rows.map((row) => ({
      captureMethod: row.capture_method,
      label: row.label,
      created: n(row.created),
    }));
  }

  /** Each close in the period under the label it carried at that moment. */
  private async outcomeRows(
    scope: LeadReportScope,
    from: Date,
    to: Date,
  ): Promise<LeadReportOutcomeRow[]> {
    const lead = this.leadScope(scope);
    const rows = await this.em
      .getConnection()
      .execute<{ label: string | null; closes: Count }[]>(
        `select a.details->>'outcomeLabel' as label, count(*) as closes
           from ${lead.from}
           join lead_activity_entity a on a.lead_id = l.id
          where ${lead.where} and a.kind = '${LeadActivityKind.CLOSED}'
            and a.created_at >= ? and a.created_at < ?
          group by 1
          order by 2 desc, 1 nulls last`,
        [...lead.params, from, to],
      );
    return rows.map((row) => ({ label: row.label, closes: n(row.closes) }));
  }

  /**
   * Waiting work as of now. Dates never narrow it: a past period does not
   * imply the backlog it had then. "Unavailable owner" follows the
   * workspace's rule — owned by someone without an accepted membership.
   */
  private currentRows(scope: LeadReportScope, now: Date) {
    const lead = this.leadScope(scope);
    const roles = AGENCY_ROLES.map((role) => `'${role}'`).join(', ');
    return this.em.getConnection().execute<CurrentRow[]>(
      `select l.agency_id,
              count(*) as open_leads,
              count(*) filter (where l.owner_id is null) as unassigned,
              count(*) filter (where l.owner_id is not null and not exists (
                select 1 from roles_entity member
                 where member.agency_id = l.agency_id
                   and member.user_id = l.owner_id
                   and member.role in (${roles})
                   and member.invitation_status = '${InvitationStatus.ACCEPTED}'
              )) as unavailable_owner,
              count(*) filter (where l.next_action_due_at < ?) as overdue
         from ${lead.from}
        where ${lead.where} and l.status = '${LeadStatus.OPEN}'
        group by l.agency_id`,
      [now, ...lead.params],
    );
  }

  private async sourceOptions(agencyId: number): Promise<string[]> {
    const rows = await this.em.getConnection().execute<{ label: string }[]>(
      `select distinct created.details->>'sourceLabel' as label
         from lead_entity l
         join lead_activity_entity created
           on created.lead_id = l.id and created.kind = '${LeadActivityKind.CREATED}'
        where l.agency_id = ? and l.erased_at is null
          and created.details->>'sourceLabel' is not null
        order by 1 limit 200`,
      [agencyId],
    );
    return rows.map((row) => row.label);
  }

  // --- requests ---

  /**
   * One `received` transition per persisted request — a repeated submit is
   * answered from the first and writes nothing — and one transition per real
   * decision. A decision may concern a request submitted in an earlier period.
   */
  private requestRows(scope: LeadReportScope, from: Date, to: Date) {
    const kind = (value: TravelerRequestTransitionKind) =>
      `count(*) filter (where t.kind = '${value}')`;
    const agency = scope.agencyId !== null ? 'and t.agency_id = ?' : '';
    return this.em.getConnection().execute<RequestRow[]>(
      `select t.agency_id,
              ${kind(TravelerRequestTransitionKind.RECEIVED)} as submitted,
              ${kind(TravelerRequestTransitionKind.ACCEPTED)} as accepted,
              ${kind(TravelerRequestTransitionKind.REJECTED)} as rejected,
              ${kind(TravelerRequestTransitionKind.RESTORED)} as restored
         from traveler_request_transition_entity t
         join traveler_request_entity r on r.id = t.request_id
        where r.erased_at is null ${agency}
          and t.created_at >= ? and t.created_at < ?
        group by t.agency_id`,
      [...(scope.agencyId !== null ? [scope.agencyId] : []), from, to],
    );
  }

  private pendingRows(scope: LeadReportScope) {
    const agency = scope.agencyId !== null ? 'and agency_id = ?' : '';
    return this.em.getConnection().execute<PendingRow[]>(
      `select agency_id, count(*) as pending
           from traveler_request_entity
          where erased_at is null and status = '${TravelerRequestStatus.PENDING}' ${agency}
          group by agency_id`,
      scope.agencyId !== null ? [scope.agencyId] : [],
    );
  }
}

function sum<Row, Key extends keyof Row>(rows: Row[], key: Key): number {
  return rows.reduce((total, row) => total + n(row[key] as Count), 0);
}
