import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { PaymentEffectEntity } from './entities/payment-effect.entity';
import { PaymentSettlementEntity } from './entities/payment-settlement.entity';
import { PayableEntity } from './entities/payable.entity';
import { PayableService } from './payable.service';
import {
  MAX_EFFECT_ATTEMPTS,
  PaymentEffectStatus,
  PaymentReviewReason,
  WORKER_BATCH_SIZE,
  retryDelayMs,
} from './payment.constants';

/**
 * Delivers settled payables to their purpose's handler (§Durable downstream
 * effects). Each effect is claimed with `SKIP LOCKED` and applied in one
 * transaction that runs the handler and marks the effect applied, so the
 * domain change and the `applied` mark commit or roll back together. A crash
 * anywhere before that commit leaves the effect `pending` for the next sweep.
 */
@Injectable()
export class PaymentEffectService {
  private readonly logger = new Logger(PaymentEffectService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly payables: PayableService,
  ) {}

  /** Worker: apply due effects one by one. Returns how many were applied. */
  async dispatchDue(now = new Date()): Promise<number> {
    let applied = 0;
    for (let i = 0; i < WORKER_BATCH_SIZE; i++) {
      const outcome = await this.applyNext(now);
      if (outcome === 'none') break;
      if (outcome === 'applied') applied += 1;
    }
    return applied;
  }

  private async applyNext(now: Date): Promise<'none' | 'applied' | 'failed'> {
    let claimedId: number | null = null;
    let attemptCount = 0;
    try {
      const done = await this.em.fork().transactional(async (em) => {
        const [effect] = await em.find(
          PaymentEffectEntity,
          {
            status: PaymentEffectStatus.PENDING,
            nextAttemptAt: { $lte: now },
          },
          {
            lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
            orderBy: { nextAttemptAt: 'ASC', id: 'ASC' },
            limit: 1,
          },
        );
        if (!effect) return false;
        claimedId = effect.id;
        attemptCount = effect.attemptCount + 1;

        const handler = this.payables.handlerFor(effect.purpose);
        if (!handler) throw new Error(PaymentReviewReason.NO_HANDLER);

        const [settlement, payable] = await Promise.all([
          em.findOneOrFail(PaymentSettlementEntity, {
            id: effect.settlement.id,
          }),
          em.findOneOrFail(PayableEntity, { id: effect.payable.id }),
        ]);
        await handler(
          {
            payablePublicId: payable.publicId,
            settlementId: settlement.publicId,
            amountMinor: settlement.amountMinor,
            currencyCode: settlement.currencyCode,
            settledAt: settlement.verifiedAt,
          },
          em,
        );

        effect.status = PaymentEffectStatus.APPLIED;
        effect.appliedAt = now;
        effect.attemptCount = attemptCount;
        effect.lastErrorCode = null;
        return true;
      });
      return done ? 'applied' : 'none';
    } catch (error) {
      if (claimedId === null) throw error;
      await this.retryLater(claimedId, attemptCount, now, error as Error);
      return 'failed';
    }
  }

  private async retryLater(
    effectId: number,
    attemptCount: number,
    now: Date,
    error: Error,
  ) {
    const exhausted = attemptCount >= MAX_EFFECT_ATTEMPTS;
    const code =
      error.message === PaymentReviewReason.NO_HANDLER
        ? PaymentReviewReason.NO_HANDLER
        : PaymentReviewReason.HANDLER_FAILED;
    this.logger.warn(
      `Payment effect ${effectId} failed (attempt ${attemptCount}): ${error.message}`,
    );
    await this.em.fork().nativeUpdate(
      PaymentEffectEntity,
      { id: effectId, status: PaymentEffectStatus.PENDING },
      {
        attemptCount,
        lastErrorCode: `${code}: ${error.message}`.slice(0, 255),
        ...(exhausted
          ? { status: PaymentEffectStatus.NEEDS_REVIEW }
          : {
              nextAttemptAt: new Date(
                now.getTime() + retryDelayMs(attemptCount),
              ),
            }),
      },
    );
  }
}
