import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PayableEntity } from './entities/payable.entity';
import { PaymentAttemptEntity } from './entities/payment-attempt.entity';
import { PaymentEffectEntity } from './entities/payment-effect.entity';
import { PaymentSettlementEntity } from './entities/payment-settlement.entity';
import {
  OPEN_ATTEMPT_STATUSES,
  PayableStatus,
  PaymentAttemptStatus,
  PaymentEffectStatus,
  PaymentJob,
  PaymentReviewReason,
  SettlementVerificationSource,
} from './payment.constants';
import { PaymentJobs } from './payment.jobs';
import type { ProviderVerification } from './providers/payment-provider.port';

type Succeeded = Extract<ProviderVerification, { outcome: 'succeeded' }>;

export type SettleResult =
  /** Settled and an effect was written for the domain. */
  | 'settled'
  /** Money recorded but not applied: see the settlement's `reviewReason`. */
  | 'recorded_for_review'
  /** This attempt already has its settlement; nothing changed. */
  | 'already_settled'
  /** Verification disagreed with the attempt; nothing settled, attempt flagged. */
  | 'mismatch'
  /** A provider said "succeeded" about a terminal non-success attempt; flagged. */
  | 'contradicted';

/**
 * The settlement transaction (decision 6 and §Confirmed settlement): one short
 * PostgreSQL transaction that locks the attempt and the payable, checks the
 * verified identity, amount and currency, inserts the settlement, marks the
 * attempt and payable, and writes the durable `PaymentEffect`. No provider
 * call happens here; callers verify first.
 */
@Injectable()
export class PaymentSettlementService {
  private readonly logger = new Logger(PaymentSettlementService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly jobs: PaymentJobs,
  ) {}

  async settle(
    attemptId: number,
    verification: Succeeded,
    source: SettlementVerificationSource,
    now = new Date(),
  ): Promise<SettleResult> {
    const result = await this.em.fork().transactional(async (em) => {
      // Lock order is always attempt, then payable, so two settlements of
      // sibling attempts serialize on the payable instead of deadlocking.
      const attempt = await em.findOneOrFail(
        PaymentAttemptEntity,
        { id: attemptId },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );

      const existing = await em.findOne(PaymentSettlementEntity, {
        paymentAttempt: attempt.id,
      });
      if (existing) return 'already_settled' as const;

      if (!OPEN_ATTEMPT_STATUSES.includes(attempt.status)) {
        attempt.reviewReason = PaymentReviewReason.CONTRADICTED;
        return 'contradicted' as const;
      }

      const mismatch = verificationMismatch(attempt, verification);
      if (mismatch) {
        // Unknown is not failed, and a mismatch is not success: the attempt
        // waits for an operator instead of moving either way.
        attempt.status = PaymentAttemptStatus.PENDING_CONFIRMATION;
        attempt.reviewReason = mismatch;
        attempt.reconcileAfter = null;
        return 'mismatch' as const;
      }

      const payable = await em.findOneOrFail(
        PayableEntity,
        { id: attempt.payable.id },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );

      attempt.providerPaymentReference ??=
        verification.providerPaymentReference;
      attempt.status = PaymentAttemptStatus.SUCCEEDED;
      attempt.confirmedAt = now;
      attempt.reconcileAfter = null;
      attempt.redirectUrl = null;

      const reviewReason = payableReviewReason(payable, now);
      const settlement = em.create(PaymentSettlementEntity, {
        publicId: randomUUID(),
        payable,
        paymentAttempt: attempt,
        provider: attempt.provider,
        providerAccountKey: attempt.providerAccountKey,
        providerSettlementReference:
          verification.providerSettlementReference ?? null,
        settlementKey: [
          attempt.provider,
          attempt.providerAccountKey,
          verification.providerPaymentReference,
        ].join(':'),
        amountMinor: verification.amountMinor,
        currencyCode: verification.currencyCode,
        occurredAt: verification.occurredAt,
        verifiedAt: now,
        verificationSource: source,
        sanitizedMetadata: verification.sanitizedMetadata ?? null,
        reviewReason,
      });
      em.persist(settlement);

      if (reviewReason) {
        // Real money that cannot be applied: recorded, flagged, never an effect.
        if (reviewReason === PaymentReviewReason.PAYABLE_EXPIRED) {
          if (payable.status === PayableStatus.OPEN) {
            payable.status = PayableStatus.EXPIRED;
          }
        }
        this.logger.warn(
          `Settlement ${settlement.publicId} recorded for review: ${reviewReason}`,
        );
        return 'recorded_for_review' as const;
      }

      payable.status = PayableStatus.SETTLED;
      payable.settledAt = now;
      em.persist(
        em.create(PaymentEffectEntity, {
          payable,
          settlement,
          purpose: payable.purpose,
          status: PaymentEffectStatus.PENDING,
          nextAttemptAt: now,
        }),
      );
      return 'settled' as const;
    });

    if (result === 'settled') {
      await this.jobs.kick(PaymentJob.DISPATCH_EFFECTS);
    }
    return result;
  }
}

function verificationMismatch(
  attempt: PaymentAttemptEntity,
  verification: Succeeded,
): PaymentReviewReason | null {
  if (verification.currencyCode !== attempt.currencyCode) {
    return PaymentReviewReason.CURRENCY_MISMATCH;
  }
  if (verification.amountMinor !== attempt.amountMinor) {
    return PaymentReviewReason.AMOUNT_MISMATCH;
  }
  if (verification.providerAccountKey !== attempt.providerAccountKey) {
    return PaymentReviewReason.ACCOUNT_MISMATCH;
  }
  if (
    !verification.providerPaymentReference ||
    (attempt.providerPaymentReference &&
      attempt.providerPaymentReference !==
        verification.providerPaymentReference)
  ) {
    return PaymentReviewReason.REFERENCE_MISMATCH;
  }
  return null;
}

/** Why a settlement for this payable cannot be applied, or null when it can. */
function payableReviewReason(
  payable: PayableEntity,
  now: Date,
): PaymentReviewReason | null {
  switch (payable.status) {
    case PayableStatus.SETTLED:
      return PaymentReviewReason.PAYABLE_ALREADY_SETTLED;
    case PayableStatus.CANCELED:
      return PaymentReviewReason.PAYABLE_CANCELED;
    case PayableStatus.EXPIRED:
      return PaymentReviewReason.PAYABLE_EXPIRED;
    case PayableStatus.OPEN:
      return payable.expiresAt && payable.expiresAt <= now
        ? PaymentReviewReason.PAYABLE_EXPIRED
        : null;
  }
}
