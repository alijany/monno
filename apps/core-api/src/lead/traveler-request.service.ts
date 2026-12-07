import {
  FilterQuery,
  LockMode,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { AgencyStatus } from 'src/agency/agency.constants';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyNotifier } from 'src/agency/agency.notifier';
import {
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { NotificationEvent } from 'src/notification/notification.constants';
import { TourEntity } from 'src/tour/tour.entity';
import {
  publicVisibilityWhere,
  tourListingBlocker,
} from 'src/tour/tour.visibility';
import { UserEntity } from 'src/user/user.entity';
import { CreateLeadDto } from './dtos/lead.dto';
import {
  CreateTravelerRequestDto,
  RejectTravelerRequestDto,
  TravelerRequestDetail,
  TravelerRequestListQueryDto,
  TravelerRequestListResponse,
  TravelerRequestReceipt,
  TravelerRequestSummary,
  TravelerRequestTour,
} from './dtos/traveler-request.dto';
import { LeadCaptureMethod } from './lead.constants';
import { AfterCommit, LeadService } from './lead.service';
import {
  TRAVELER_REQUEST_PAGE_SIZE,
  TravelerRequestRejectReason,
  TravelerRequestStatus,
  TravelerRequestTransitionKind,
} from './traveler-request.constants';
import {
  TravelerRequestEntity,
  TravelerRequestTransitionEntity,
} from './traveler-request.entity';

const PREVIEW_LENGTH = 140;

/**
 * Everything a repeat must match to count as the same submission. Hashed, so
 * the replay check never needs the contact values themselves.
 */
export function requestFingerprint(
  tourId: number,
  dto: Pick<CreateTravelerRequestDto, 'phone' | 'name' | 'message' | 'locale'>,
): string {
  return createHash('sha256')
    .update(
      JSON.stringify([
        tourId,
        dto.phone,
        dto.name || null,
        dto.message || null,
        dto.locale,
      ]),
    )
    .digest('hex');
}

const personName = (user?: UserEntity | null) =>
  user ? user.name || user.phone || null : null;

/**
 * Traveler requests: public intake and the agency's accept/reject decisions
 * (docs/engine/e7-public-site.md §Traveler requests).
 *
 * Intake never creates a lead. Acceptance creates exactly one, in the same
 * transaction that locks the request and marks it accepted, so a retry or a
 * colleague's simultaneous accept finds the lead that already exists.
 */
@Injectable()
export class TravelerRequestService {
  constructor(
    private readonly em: EntityManager,
    private readonly leads: LeadService,
    private readonly notifier: AgencyNotifier,
  ) {}

  // --- public ---

  async submit(
    tourId: number,
    dto: CreateTravelerRequestDto,
  ): Promise<TravelerRequestReceipt> {
    const em = this.em.fork();
    const fingerprint = requestFingerprint(tourId, dto);

    // A repeat is answered before eligibility, so a lost response for a tour
    // that has since departed still gets its receipt back.
    const prior = await em.findOne(
      TravelerRequestEntity,
      { requestKey: dto.requestKey },
      { populate: ['agency'] },
    );
    if (prior) return this.replay(prior, fingerprint);

    const tour = await em.findOne(
      TourEntity,
      { ...publicVisibilityWhere(), id: tourId } as FilterQuery<TourEntity>,
      { populate: ['agency'] },
    );
    if (!tour) {
      throw new CodedNotFoundException(
        'traveler_request.tour_unavailable',
        'This tour is no longer accepting requests.',
        { id: tourId },
      );
    }

    let request: TravelerRequestEntity;
    try {
      request = await em.transactional(async (tx) => {
        const created = tx.create(TravelerRequestEntity, {
          agency: tx.getReference(AgencyEntity, tour.agency.id),
          tour: tx.getReference(TourEntity, tour.id),
          tourTitle: tour.title ?? null,
          receipt: randomUUID(),
          requestKey: dto.requestKey,
          fingerprint,
          locale: dto.locale,
          contactName: dto.name || null,
          phone: dto.phone,
          message: dto.message || null,
          consentAt: new Date(),
        });
        tx.create(TravelerRequestTransitionEntity, {
          request: created,
          agency: tx.getReference(AgencyEntity, tour.agency.id),
          kind: TravelerRequestTransitionKind.RECEIVED,
        });
        await tx.flush();
        return created;
      });
    } catch (error) {
      // Two copies of one submit raced; the loser answers with the winner.
      if (!(error instanceof UniqueConstraintViolationException)) throw error;
      const winner = await this.em
        .fork()
        .findOne(
          TravelerRequestEntity,
          { requestKey: dto.requestKey },
          { populate: ['agency'] },
        );
      if (!winner) throw error;
      return this.replay(winner, fingerprint);
    }

    // After the commit and only on first intake. The notifier never throws,
    // so a delivery problem can neither lose the request nor make the client
    // retry it into a second one.
    await this.notifier.notifyMembers(
      tour.agency.id,
      NotificationEvent.TRAVELER_REQUEST_RECEIVED,
      {
        message: 'A traveler sent a request about one of your tours.',
        link: `/dashboard/leads/requests/${request.id}`,
        metadata: {
          travelerRequestId: request.id,
          tourTitle: tour.title ?? null,
        },
      },
    );

    return {
      receipt: request.receipt,
      submittedAt: request.created_at,
      agencyName: tour.agency.name,
    };
  }

  private replay(
    prior: TravelerRequestEntity,
    fingerprint: string,
  ): TravelerRequestReceipt {
    // After erasure the fingerprint is gone with the contact values; the bare
    // receipt is all a replay can ever get back.
    if (!prior.erasedAt && prior.fingerprint !== fingerprint) {
      throw new CodedConflictException(
        'traveler_request.key_conflict',
        'This request key was already used for a different request.',
      );
    }
    return {
      receipt: prior.receipt,
      submittedAt: prior.created_at,
      agencyName: prior.agency.name,
    };
  }

  // --- agency reads ---

  async list(
    agencyId: number,
    query: TravelerRequestListQueryDto,
  ): Promise<TravelerRequestListResponse> {
    const em = this.em.fork();
    const where: FilterQuery<TravelerRequestEntity> = {
      agency: agencyId,
      erasedAt: null,
    };
    if (query.status) where.status = query.status;

    const [[rows, total], counts] = await Promise.all([
      em.findAndCount(TravelerRequestEntity, where, {
        populate: ['tour', 'tour.agency', 'tour.departures'],
        orderBy: { created_at: 'DESC', id: 'DESC' },
        limit: query.limit ?? TRAVELER_REQUEST_PAGE_SIZE,
        offset: query.offset ?? 0,
      }),
      this.counts(em, agencyId),
    ]);

    return { items: rows.map((row) => this.toSummary(row)), total, counts };
  }

  async detail(
    agencyId: number,
    requestId: number,
  ): Promise<TravelerRequestDetail> {
    const em = this.em.fork();
    const request = await em.findOne(
      TravelerRequestEntity,
      { id: requestId, agency: agencyId, erasedAt: null },
      { populate: ['tour', 'tour.agency', 'tour.departures', 'decidedBy'] },
    );
    if (!request) throw this.notFound(requestId);

    const transitions = await em.find(
      TravelerRequestTransitionEntity,
      { request: request.id },
      { populate: ['actor'], orderBy: { created_at: 'ASC', id: 'ASC' } },
    );

    return {
      ...this.toSummary(request),
      message: request.message ?? null,
      locale: request.locale,
      consentAt: request.consentAt,
      rejectNote: request.rejectNote ?? null,
      decidedBy: personName(request.decidedBy),
      transitions: transitions.map((transition) => ({
        kind: transition.kind,
        actor: personName(transition.actor),
        reason: transition.reason ?? null,
        at: transition.created_at,
      })),
    };
  }

  // --- agency commands ---

  /**
   * Accepts into exactly one lead. Accepting an already accepted request —
   * a retry after a lost response, or a colleague who got there first —
   * returns the lead that exists. Accepting is not a response and claims no
   * responsibility; only an owner explicitly chosen in the form assigns.
   */
  async accept(
    agencyId: number,
    actor: UserEntity,
    requestId: number,
    dto: CreateLeadDto,
  ): Promise<number> {
    const tasks: (() => Promise<void>)[] = [];
    const afterCommit: AfterCommit = (task) => tasks.push(task);

    try {
      const leadId = await this.em.transactional(async (em) => {
        const request = await this.lock(em, agencyId, requestId);
        if (request.status === TravelerRequestStatus.ACCEPTED) {
          return request.lead!.id;
        }
        if (request.status === TravelerRequestStatus.REJECTED) {
          throw new CodedConflictException(
            'traveler_request.rejected',
            'Restore this request before accepting it.',
          );
        }

        const lead = await this.leads.buildLead(
          em,
          agencyId,
          actor,
          dto,
          afterCommit,
          {
            captureMethod: LeadCaptureMethod.TRAVELER_REQUEST,
            travelerRequestId: request.id,
          },
        );
        request.status = TravelerRequestStatus.ACCEPTED;
        request.lead = lead;
        this.decide(em, request, actor, TravelerRequestTransitionKind.ACCEPTED);
        await em.flush();
        return lead.id;
      });
      // A replayed accept queued nothing; a new one may alert an assignee.
      for (const task of tasks) await task();
      return leadId;
    } catch (error) {
      if (!(error instanceof UniqueConstraintViolationException)) throw error;
      // Either the lead link raced (someone else's accept won), or the
      // request key was already spent on a different command.
      const current = await this.em.fork().findOne(TravelerRequestEntity, {
        id: requestId,
        agency: agencyId,
        erasedAt: null,
      });
      if (current?.lead) return current.lead.id;
      throw new CodedConflictException(
        'lead.request_conflict',
        'This request key was already used for something else.',
      );
    }
  }

  async reject(
    agencyId: number,
    actor: UserEntity,
    requestId: number,
    dto: RejectTravelerRequestDto,
  ): Promise<void> {
    await this.em.transactional(async (em) => {
      const request = await this.lock(em, agencyId, requestId);
      this.refuseAccepted(request);

      const note =
        dto.note === undefined ? request.rejectNote ?? null : dto.note || null;
      if (request.status === TravelerRequestStatus.REJECTED) {
        // Correcting the reason or note of a rejection is not a new decision.
        request.rejectReason = dto.reason;
        request.rejectNote = note;
        return;
      }

      request.status = TravelerRequestStatus.REJECTED;
      request.rejectReason = dto.reason;
      request.rejectNote = note;
      this.decide(
        em,
        request,
        actor,
        TravelerRequestTransitionKind.REJECTED,
        dto.reason,
      );
    });
  }

  async restore(
    agencyId: number,
    actor: UserEntity,
    requestId: number,
  ): Promise<void> {
    await this.em.transactional(async (em) => {
      const request = await this.lock(em, agencyId, requestId);
      this.refuseAccepted(request);
      // Already pending: nothing to undo.
      if (request.status === TravelerRequestStatus.PENDING) return;

      request.status = TravelerRequestStatus.PENDING;
      request.rejectReason = null;
      request.rejectNote = null;
      this.decide(em, request, actor, TravelerRequestTransitionKind.RESTORED);
    });
  }

  // --- helpers ---

  private async lock(
    em: EntityManager,
    agencyId: number,
    requestId: number,
  ): Promise<TravelerRequestEntity> {
    const request = await em.findOne(
      TravelerRequestEntity,
      { id: requestId, agency: agencyId, erasedAt: null },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
    if (!request) throw this.notFound(requestId);
    return request;
  }

  /** Closing an accepted matter is the lead's lifecycle, not a rejection. */
  private refuseAccepted(request: TravelerRequestEntity) {
    if (request.status === TravelerRequestStatus.ACCEPTED) {
      throw new CodedConflictException(
        'traveler_request.already_accepted',
        'This request is already a lead; follow it up there.',
      );
    }
  }

  private decide(
    em: EntityManager,
    request: TravelerRequestEntity,
    actor: UserEntity,
    kind: TravelerRequestTransitionKind,
    reason?: TravelerRequestRejectReason,
  ) {
    const actorRef = em.getReference(UserEntity, actor.id);
    request.decidedAt = new Date();
    request.decidedBy = actorRef;
    em.create(TravelerRequestTransitionEntity, {
      request,
      agency: request.agency,
      kind,
      actor: actorRef,
      reason: reason ?? null,
    });
  }

  private async counts(
    em: EntityManager,
    agencyId: number,
  ): Promise<Record<TravelerRequestStatus, number>> {
    const statuses = Object.values(TravelerRequestStatus);
    const values = await Promise.all(
      statuses.map((status) =>
        em.count(TravelerRequestEntity, {
          agency: agencyId,
          erasedAt: null,
          status,
        }),
      ),
    );
    return Object.fromEntries(
      statuses.map((status, index) => [status, values[index]]),
    ) as Record<TravelerRequestStatus, number>;
  }

  private toTour(request: TravelerRequestEntity): TravelerRequestTour {
    const tour = request.tour;
    return {
      id: tour?.id ?? null,
      title: tour?.title ?? request.tourTitle ?? null,
      publiclyListed:
        !!tour &&
        tourListingBlocker(tour) === null &&
        tour.agency.status === AgencyStatus.ACTIVE,
    };
  }

  private toSummary(request: TravelerRequestEntity): TravelerRequestSummary {
    const message = request.message ?? null;
    return {
      id: request.id,
      status: request.status,
      contactName: request.contactName ?? null,
      phone: request.phone ?? '',
      messagePreview:
        message && message.length > PREVIEW_LENGTH
          ? `${message.slice(0, PREVIEW_LENGTH)}…`
          : message,
      tour: this.toTour(request),
      submittedAt: request.created_at,
      decidedAt: request.decidedAt ?? null,
      rejectReason: request.rejectReason ?? null,
      leadId: request.lead?.id ?? null,
    };
  }

  private notFound(id: number) {
    return new CodedNotFoundException(
      'traveler_request.not_found',
      `Traveler request ${id} not found`,
      { id },
    );
  }
}
