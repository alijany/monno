import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CodedNotFoundException } from 'src/libs/error/error.exception.coded';
import { NotificationEvent } from 'src/notification/notification.constants';
import {
  LeadActivityDetails,
  LeadActivityEntity,
} from './lead-activity.entity';
import { LeadEntity } from './lead.entity';
import { TravelerRequestEntity } from './traveler-request.entity';

/**
 * Strips everything a person typed from an activity's details, keeping only
 * the structural facts (kinds, operations, entry ids, capture method). A
 * source label or entry label can hold a name or a phone number as easily as
 * a category, so neither survives erasure.
 */
export function eraseActivityDetails(
  details: LeadActivityDetails | undefined,
): LeadActivityDetails | undefined {
  if (!details) return details;
  if ('sourceLabel' in details) return { ...details, sourceLabel: null };
  if ('outcomeLabel' in details) return { ...details, outcomeLabel: null };
  if ('changes' in details) {
    return {
      changes: details.changes.map(({ field, operation, entryId }) => ({
        field,
        operation,
        ...(entryId ? { entryId } : {}),
      })),
    };
  }
  return details;
}

/**
 * Internal operator primitive for an accepted, identity-verified removal
 * request about one lead. There is deliberately no HTTP route: the request is
 * verified out of band, the same way `EngagementDataRemovalService` is used.
 *
 * Readable content is cleared and the lead disappears from every read, while
 * the row and its activities stay as non-content evidence — which is also what
 * lets a stale create or edit retry answer "not found" instead of recreating
 * the record.
 */
@Injectable()
export class LeadDataRemovalService {
  constructor(private readonly em: EntityManager) {}

  /**
   * Erases one lead and, when it was accepted from a traveler request, that
   * request too: the request holds the same person's contact and message.
   */
  async eraseLead(
    agencyId: number,
    leadId: number,
  ): Promise<{
    erased: boolean;
    activities: number;
    notifications: number;
    requestErased: boolean;
  }> {
    return this.em.transactional(async (em) => {
      const lead = await em.findOne(
        LeadEntity,
        { id: leadId, agency: agencyId },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!lead) {
        throw new CodedNotFoundException(
          'lead.not_found',
          `Lead ${leadId} not found`,
          { id: leadId },
        );
      }
      const request = await this.lockRequest(em, agencyId, { lead: lead.id });
      const requestErased = request
        ? (await this.clearRequest(em, request)) > 0
        : false;
      const result = await this.clearLead(em, lead);
      await em.flush();
      return { ...result, requestErased };
    });
  }

  /**
   * Erases one traveler request and the lead it became, if accepted. The row
   * stays as the opaque receipt/key anchor, so a replayed submit answers with
   * the receipt and never recreates readable data, and an erased request can
   * no longer be accepted or restored.
   */
  async eraseTravelerRequest(
    agencyId: number,
    requestId: number,
  ): Promise<{
    erased: boolean;
    notifications: number;
    leadErased: boolean;
  }> {
    return this.em.transactional(async (em) => {
      const request = await this.lockRequest(em, agencyId, { id: requestId });
      if (!request) {
        throw new CodedNotFoundException(
          'traveler_request.not_found',
          `Traveler request ${requestId} not found`,
          { id: requestId },
        );
      }
      if (request.erasedAt) {
        return { erased: false, notifications: 0, leadErased: false };
      }

      const notifications = await this.clearRequest(em, request);
      let leadErased = false;
      if (request.lead) {
        const lead = await em.findOne(
          LeadEntity,
          { id: request.lead.id, agency: agencyId },
          { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
        );
        if (lead) leadErased = (await this.clearLead(em, lead)).erased;
      }
      await em.flush();
      return { erased: true, notifications, leadErased };
    });
  }

  private lockRequest(
    em: EntityManager,
    agencyId: number,
    where: { id: number } | { lead: number },
  ) {
    return em.findOne(
      TravelerRequestEntity,
      { ...where, agency: agencyId },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
  }

  /** Returns how many received-request notifications were stripped. */
  private async clearRequest(
    em: EntityManager,
    request: TravelerRequestEntity,
  ): Promise<number> {
    if (request.erasedAt) return 0;
    request.contactName = null;
    request.phone = null;
    request.message = null;
    request.rejectNote = null;
    // Derived from the contact values, so it goes too; replay then answers
    // with the bare receipt.
    request.fingerprint = null;
    request.erasedAt = new Date();

    const result = await em.getConnection().execute<{ affectedRows: number }>(
      `update notification_entity
            set metadata = jsonb_build_object('travelerRequestId', ?::int, 'erased', true)
          where event = ? and metadata->>'travelerRequestId' = ?`,
      [
        request.id,
        NotificationEvent.TRAVELER_REQUEST_RECEIVED,
        String(request.id),
      ],
      'run',
      em.getTransactionContext(),
    );
    return result.affectedRows ?? 0;
  }

  private async clearLead(
    em: EntityManager,
    lead: LeadEntity,
  ): Promise<{ erased: boolean; activities: number; notifications: number }> {
    // Already erased: idempotent, nothing left to clear.
    if (lead.erasedAt) {
      return { erased: false, activities: 0, notifications: 0 };
    }

    lead.title = null;
    lead.contactName = null;
    lead.contactDetails = null;
    lead.sourceLabel = null;
    lead.notes = null;
    lead.entries = [];
    lead.nextActionText = null;
    lead.outcomeLabel = null;
    lead.outcomeNote = null;
    lead.erasedAt = new Date();

    const activities = await em.find(LeadActivityEntity, { lead: lead.id });
    for (const activity of activities) {
      activity.details = eraseActivityDetails(activity.details);
    }

    // Assignment alerts carry the title for display. Strip every readable
    // value so the bell and history fall back to the generic stored message.
    // Same transaction as the rest of the erasure.
    const notifications = await em
      .getConnection()
      .execute<{ affectedRows: number }>(
        `update notification_entity
            set metadata = jsonb_build_object('leadId', ?::int, 'erased', true)
          where event = ? and metadata->>'leadId' = ?`,
        [lead.id, NotificationEvent.LEAD_ASSIGNED, String(lead.id)],
        'run',
        em.getTransactionContext(),
      );

    return {
      erased: true,
      activities: activities.length,
      notifications: notifications.affectedRows ?? 0,
    };
  }
}
