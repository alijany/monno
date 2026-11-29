import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { PaymentAttemptEntity } from './entities/payment-attempt.entity';
import { PaymentAttemptService } from './payment-attempt.service';
import { PaymentSettlementService } from './payment-settlement.service';
import {
  MAX_RECONCILE_CHECKS,
  OPEN_ATTEMPT_STATUSES,
  PaymentAttemptStatus,
  PaymentReviewReason,
  SettlementVerificationSource,
  WORKER_BATCH_SIZE,
  retryDelayMs,
} from './payment.constants';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';
import { verifySafely } from './provider-event.service';

/** A claimed attempt is re-claimable after this long, in case its worker died. */
const RECONCILE_LEASE_MS = 5 * 60_000;

/**
 * The stale-attempt reconciler (§Reconciliation and recovery): every open
 * attempt whose `reconcileAfter` has passed is inquired about where the
 * provider supports it, by the attempt's public id. It verifies rather than
 * re-initiates, and never fabricates success: without an authoritative answer
 * within its budget an attempt is flagged `unresolved` for an operator.
 */
@Injectable()
export class PaymentReconcilerService {
  private readonly logger = new Logger(PaymentReconcilerService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly providers: PaymentProviderRegistry,
    private readonly attempts: PaymentAttemptService,
    private readonly settlements: PaymentSettlementService,
  ) {}

  async reconcileDue(now = new Date()): Promise<number> {
    const claimed = await this.claim(now);
    for (const attempt of claimed) {
      try {
        await this.reconcile(attempt, now);
      } catch (error) {
        this.logger.warn(
          `Reconciling attempt ${attempt.publicId} failed: ${
            (error as Error).message
          }`,
        );
      }
    }
    return claimed.length;
  }

  private async claim(now: Date): Promise<PaymentAttemptEntity[]> {
    return this.em.fork().transactional(async (em) => {
      const due = await em.find(
        PaymentAttemptEntity,
        {
          status: { $in: OPEN_ATTEMPT_STATUSES },
          reviewReason: null,
          reconcileAfter: { $lte: now },
        },
        {
          lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
          orderBy: { reconcileAfter: 'ASC', id: 'ASC' },
          limit: WORKER_BATCH_SIZE,
        },
      );
      for (const attempt of due) {
        attempt.reconcileChecks += 1;
        attempt.reconcileAfter = new Date(now.getTime() + RECONCILE_LEASE_MS);
      }
      return due;
    });
  }

  private async reconcile(attempt: PaymentAttemptEntity, now: Date) {
    const provider = this.providers.get(attempt.provider);
    const verification = provider?.inquire
      ? await verifySafely(provider, attempt, 'inquire')
      : ({ outcome: 'pending' } as const);

    switch (verification.outcome) {
      case 'succeeded':
        await this.settlements.settle(
          attempt.id,
          verification,
          SettlementVerificationSource.PROVIDER_API,
          now,
        );
        return;
      case 'failed':
        await this.attempts.markFailed(
          attempt.id,
          verification.failureCode,
          verification.failureDetail,
        );
        return;
      case 'not_found':
        // The provider never saw this purchase: only safe to fail while we
        // never received a reference for it.
        if (
          attempt.status === PaymentAttemptStatus.CREATED &&
          !attempt.providerPaymentReference
        ) {
          await this.attempts.markFailed(attempt.id, 'not_initiated');
          return;
        }
        break;
    }

    if (attempt.reconcileChecks >= MAX_RECONCILE_CHECKS) {
      await this.em.fork().nativeUpdate(
        PaymentAttemptEntity,
        { id: attempt.id, status: { $in: OPEN_ATTEMPT_STATUSES } },
        {
          reviewReason: PaymentReviewReason.UNRESOLVED,
          reconcileAfter: null,
        },
      );
      return;
    }
    await this.em.fork().nativeUpdate(
      PaymentAttemptEntity,
      { id: attempt.id, status: { $in: OPEN_ATTEMPT_STATUSES } },
      {
        reconcileAfter: new Date(
          now.getTime() + retryDelayMs(attempt.reconcileChecks),
        ),
      },
    );
  }
}
