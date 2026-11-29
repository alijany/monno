import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import {
  CodedBadRequestException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { PaymentAttemptEntity } from './entities/payment-attempt.entity';
import { ProviderEventEntity } from './entities/provider-event.entity';
import { PaymentAttemptService } from './payment-attempt.service';
import { PaymentSettlementService } from './payment-settlement.service';
import {
  MAX_EVENT_ATTEMPTS,
  PaymentJob,
  PaymentReviewReason,
  ProviderEventStatus,
  RECONCILE_AFTER_MS,
  SettlementVerificationSource,
  WORKER_BATCH_SIZE,
  retryDelayMs,
} from './payment.constants';
import { PaymentJobs } from './payment.jobs';
import type {
  PaymentProvider,
  ProviderEventRequest,
} from './providers/payment-provider.port';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';

/** A claimed event is re-claimable after this long, in case its worker died. */
const EVENT_LEASE_MS = 5 * 60_000;

/**
 * The provider event inbox. `receive` is all the public endpoint does:
 * persist idempotently and acknowledge. `processDue` is the worker that turns
 * an event into an authoritative verification.
 */
@Injectable()
export class ProviderEventService {
  private readonly logger = new Logger(ProviderEventService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly providers: PaymentProviderRegistry,
    private readonly attempts: PaymentAttemptService,
    private readonly settlements: PaymentSettlementService,
    private readonly jobs: PaymentJobs,
  ) {}

  async receive(
    providerKey: string,
    request: ProviderEventRequest,
    now = new Date(),
  ): Promise<void> {
    const provider = this.providers.get(providerKey);
    if (!provider) {
      throw new CodedNotFoundException(
        'payment.provider_not_found',
        `Unknown payment provider ${providerKey}`,
      );
    }
    const parsed = provider.parseEvent(request);
    if (!parsed) {
      throw new CodedBadRequestException(
        'payment.event_rejected',
        'The provider event could not be verified',
      );
    }

    const em = this.em.fork();
    const attempt = await findAttempt(em, provider.key, parsed);
    // Insert-or-ignore on the inbox's unique key: a duplicate delivery is
    // acknowledged and changes nothing.
    await em
      .createQueryBuilder(ProviderEventEntity)
      .insert({
        provider: provider.key,
        providerAccountKey: parsed.providerAccountKey,
        providerEventKey: parsed.providerEventKey.slice(0, 255),
        paymentAttempt: attempt?.id ?? null,
        attemptPublicId: parsed.attemptPublicId?.slice(0, 64) ?? null,
        providerPaymentReference:
          parsed.providerPaymentReference?.slice(0, 128) ?? null,
        receivedAt: now,
        status: ProviderEventStatus.RECEIVED,
        attemptCount: 0,
        nextAttemptAt: now,
        payloadSanitized: parsed.payloadSanitized ?? null,
        created_at: now,
        updated_at: now,
      })
      .onConflict(['provider', 'providerAccountKey', 'providerEventKey'])
      .ignore()
      .execute();

    await this.jobs.kick(PaymentJob.PROCESS_EVENTS);
  }

  /** Worker: verify every due event. Returns how many were handled. */
  async processDue(now = new Date()): Promise<number> {
    const claimed = await this.claim(now);
    for (const event of claimed) {
      try {
        await this.process(event, now);
      } catch (error) {
        await this.retryLater(event, now, (error as Error).message);
      }
    }
    return claimed.length;
  }

  /**
   * Claim due rows with `SKIP LOCKED`, so concurrent workers never take the
   * same event, and lease them by pushing `nextAttemptAt` out.
   */
  private async claim(now: Date): Promise<ProviderEventEntity[]> {
    return this.em.fork().transactional(async (em) => {
      const due = await em.find(
        ProviderEventEntity,
        {
          status: {
            $in: [ProviderEventStatus.RECEIVED, ProviderEventStatus.PROCESSING],
          },
          nextAttemptAt: { $lte: now },
        },
        {
          lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
          orderBy: { nextAttemptAt: 'ASC', id: 'ASC' },
          limit: WORKER_BATCH_SIZE,
        },
      );
      for (const event of due) {
        event.status = ProviderEventStatus.PROCESSING;
        event.attemptCount += 1;
        event.nextAttemptAt = new Date(now.getTime() + EVENT_LEASE_MS);
      }
      return due;
    });
  }

  private async process(event: ProviderEventEntity, now: Date) {
    const em = this.em.fork();
    const attempt = event.paymentAttempt
      ? await em.findOne(PaymentAttemptEntity, { id: event.paymentAttempt.id })
      : await findAttempt(em, event.provider, {
          attemptPublicId: event.attemptPublicId ?? undefined,
          providerPaymentReference: event.providerPaymentReference ?? undefined,
          providerAccountKey: event.providerAccountKey,
        });
    if (!attempt) {
      return this.finish(
        event,
        ProviderEventStatus.NEEDS_REVIEW,
        PaymentReviewReason.UNKNOWN_ATTEMPT,
      );
    }

    const provider = this.providers.get(event.provider);
    if (!provider) throw new Error(`provider ${event.provider} not registered`);

    const verification = await verifySafely(provider, attempt);
    switch (verification.outcome) {
      case 'succeeded':
        await this.settlements.settle(
          attempt.id,
          verification,
          SettlementVerificationSource.PROVIDER_EVENT,
          now,
        );
        break;
      case 'failed':
        await this.attempts.markFailed(
          attempt.id,
          verification.failureCode,
          verification.failureDetail,
        );
        break;
      default:
        // Unknown stays pending; the reconciler owns it from here.
        await this.attempts.markPendingConfirmation(
          attempt.id,
          new Date(now.getTime() + RECONCILE_AFTER_MS),
        );
    }
    await this.finish(event, ProviderEventStatus.PROCESSED, null, attempt.id);
  }

  private async finish(
    event: ProviderEventEntity,
    status: ProviderEventStatus,
    lastErrorCode: string | null,
    attemptId?: number,
  ) {
    await this.em.fork().nativeUpdate(
      ProviderEventEntity,
      { id: event.id },
      {
        status,
        lastErrorCode,
        nextAttemptAt: null,
        ...(attemptId ? { paymentAttempt: attemptId } : {}),
      },
    );
  }

  private async retryLater(
    event: ProviderEventEntity,
    now: Date,
    message: string,
  ) {
    const exhausted = event.attemptCount >= MAX_EVENT_ATTEMPTS;
    this.logger.warn(
      `Provider event ${event.id} failed (attempt ${event.attemptCount}): ${message}`,
    );
    await this.em.fork().nativeUpdate(
      ProviderEventEntity,
      { id: event.id },
      exhausted
        ? {
            status: ProviderEventStatus.NEEDS_REVIEW,
            lastErrorCode: 'processing_failed',
            nextAttemptAt: null,
          }
        : {
            status: ProviderEventStatus.RECEIVED,
            lastErrorCode: 'processing_failed',
            nextAttemptAt: new Date(
              now.getTime() + retryDelayMs(event.attemptCount),
            ),
          },
    );
  }
}

async function findAttempt(
  em: EntityManager,
  provider: string,
  refs: {
    attemptPublicId?: string;
    providerPaymentReference?: string;
    providerAccountKey: string;
  },
): Promise<PaymentAttemptEntity | null> {
  if (refs.providerPaymentReference) {
    const byReference = await em.findOne(PaymentAttemptEntity, {
      provider,
      providerAccountKey: refs.providerAccountKey,
      providerPaymentReference: refs.providerPaymentReference,
    });
    if (byReference) return byReference;
  }
  if (refs.attemptPublicId && /^[0-9a-f-]{36}$/i.test(refs.attemptPublicId)) {
    return em.findOne(PaymentAttemptEntity, {
      provider,
      publicId: refs.attemptPublicId,
    });
  }
  return null;
}

/**
 * Ask the provider for its authoritative answer. A thrown error — timeout,
 * outage — is "unknown", never failure.
 */
export async function verifySafely(
  provider: PaymentProvider,
  attempt: PaymentAttemptEntity,
  mode: 'verify' | 'inquire' = 'verify',
) {
  const refs = {
    attemptPublicId: attempt.publicId,
    providerPaymentReference: attempt.providerPaymentReference,
    amountMinor: attempt.amountMinor,
    currencyCode: attempt.currencyCode,
  };
  try {
    return mode === 'inquire' && provider.inquire
      ? await provider.inquire(refs)
      : await provider.verify(refs);
  } catch {
    return { outcome: 'pending' } as const;
  }
}
