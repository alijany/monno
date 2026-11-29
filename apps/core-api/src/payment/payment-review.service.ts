import { EntityManager } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { PaymentAttemptEntity } from './entities/payment-attempt.entity';
import { PaymentEffectEntity } from './entities/payment-effect.entity';
import { PaymentSettlementEntity } from './entities/payment-settlement.entity';
import { ProviderEventEntity } from './entities/provider-event.entity';
import { PaymentEffectStatus, ProviderEventStatus } from './payment.constants';

const REVIEW_LIMIT = 50;

/**
 * Every row durably flagged for an operator, newest first. Read-only:
 * resolving an item is a guarded, audited operation that is not built yet.
 */
@Injectable()
export class PaymentReviewService {
  constructor(private readonly em: EntityManager) {}

  async needsReview() {
    const em = this.em.fork();
    const options = {
      orderBy: { id: 'DESC' as const },
      limit: REVIEW_LIMIT,
      populate: ['payable'] as never[],
    };
    const [attempts, settlements, events, effects] = await Promise.all([
      em.find(PaymentAttemptEntity, { reviewReason: { $ne: null } }, options),
      em.find(
        PaymentSettlementEntity,
        { reviewReason: { $ne: null } },
        options,
      ),
      em.find(
        ProviderEventEntity,
        { status: ProviderEventStatus.NEEDS_REVIEW },
        { orderBy: { id: 'DESC' }, limit: REVIEW_LIMIT },
      ),
      em.find(
        PaymentEffectEntity,
        { status: PaymentEffectStatus.NEEDS_REVIEW },
        options,
      ),
    ]);

    return {
      attempts: attempts.map((a) => ({
        publicId: a.publicId,
        payablePublicId: a.payable.publicId,
        provider: a.provider,
        status: a.status,
        reviewReason: a.reviewReason,
        amountMinor: a.amountMinor,
        currencyCode: a.currencyCode,
        providerPaymentReference: a.providerPaymentReference ?? null,
        updatedAt: a.updated_at,
      })),
      settlements: settlements.map((s) => ({
        publicId: s.publicId,
        payablePublicId: s.payable.publicId,
        provider: s.provider,
        reviewReason: s.reviewReason,
        amountMinor: s.amountMinor,
        currencyCode: s.currencyCode,
        verifiedAt: s.verifiedAt,
      })),
      events: events.map((e) => ({
        id: e.id,
        provider: e.provider,
        providerEventKey: e.providerEventKey,
        attemptPublicId: e.attemptPublicId ?? null,
        lastErrorCode: e.lastErrorCode ?? null,
        receivedAt: e.receivedAt,
      })),
      effects: effects.map((e) => ({
        id: e.id,
        payablePublicId: e.payable.publicId,
        purpose: e.purpose,
        attemptCount: e.attemptCount,
        lastErrorCode: e.lastErrorCode ?? null,
      })),
    };
  }
}
