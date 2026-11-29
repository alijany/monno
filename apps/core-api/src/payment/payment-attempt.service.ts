import {
  EntityManager,
  LockMode,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedForbiddenException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { UserEntity } from 'src/user/user.entity';
import {
  InitiatePaymentDto,
  PaymentAttemptView,
  toPaymentAttemptView,
} from './dtos/payment-attempt.dto';
import { PayableEntity } from './entities/payable.entity';
import { PaymentAttemptEntity } from './entities/payment-attempt.entity';
import {
  OPEN_ATTEMPT_STATUSES,
  PayableStatus,
  PaymentAttemptStatus,
  RECONCILE_AFTER_MS,
} from './payment.constants';
import { PaymentConfig } from './payment.config';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';
import { ProviderRejectedError } from './providers/payment-provider.port';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Payment attempts: idempotent initiation by the payer, the provider call
 * after commit, and the guarded status moves the workers make. Every move is
 * a conditional update from a non-terminal status, so terminal states are
 * monotonic under concurrency.
 */
@Injectable()
export class PaymentAttemptService {
  private readonly logger = new Logger(PaymentAttemptService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly providers: PaymentProviderRegistry,
    private readonly config: PaymentConfig,
  ) {}

  async initiate(
    payer: Pick<UserEntity, 'id'>,
    payablePublicId: string,
    dto: InitiatePaymentDto,
    now = new Date(),
  ): Promise<PaymentAttemptView> {
    const { attempt, created } = await this.findOrCreate(
      payer,
      payablePublicId,
      dto,
      now,
    );
    if (created) await this.callProvider(attempt);
    return this.view(attempt.id);
  }

  /** The payer's view of an attempt; anyone else is refused. */
  async get(
    payer: Pick<UserEntity, 'id'>,
    publicId: string,
  ): Promise<PaymentAttemptView> {
    const attempt = UUID_PATTERN.test(publicId)
      ? await this.em
          .fork()
          .findOne(
            PaymentAttemptEntity,
            { publicId },
            { populate: ['payable'] },
          )
      : null;
    if (!attempt) throw attemptNotFound(publicId);
    if (attempt.payable.payer.id !== payer.id) throw notPayer();
    return toPaymentAttemptView(attempt);
  }

  /**
   * Short transaction: lock the payable, return the attempt this idempotency
   * key already made, or create one. No provider call in here.
   */
  private async findOrCreate(
    payer: Pick<UserEntity, 'id'>,
    payablePublicId: string,
    dto: InitiatePaymentDto,
    now: Date,
  ): Promise<{ attempt: PaymentAttemptEntity; created: boolean }> {
    try {
      return await this.em.fork().transactional(async (em) => {
        const payable = UUID_PATTERN.test(payablePublicId)
          ? await em.findOne(
              PayableEntity,
              { publicId: payablePublicId },
              { lockMode: LockMode.PESSIMISTIC_WRITE },
            )
          : null;
        if (!payable) {
          throw new CodedNotFoundException(
            'payment.payable_not_found',
            `Payable ${payablePublicId} not found`,
          );
        }
        if (payable.payer.id !== payer.id) throw notPayer();

        const existing = await em.findOne(PaymentAttemptEntity, {
          payable: payable.id,
          idempotencyKey: dto.idempotencyKey,
        });
        if (existing) {
          if (existing.method !== dto.method) {
            throw new CodedConflictException(
              'payment.idempotency_key_reused',
              'This idempotency key was used for a different request',
            );
          }
          return { attempt: existing, created: false };
        }

        if (
          payable.status !== PayableStatus.OPEN ||
          (payable.expiresAt && payable.expiresAt <= now)
        ) {
          throw new CodedConflictException(
            'payment.payable_not_open',
            'This payable can no longer be paid',
            { status: payable.status },
          );
        }

        const provider = this.providers.forMethod(
          dto.method,
          payable.currencyCode,
        );
        if (!provider) {
          throw new CodedBadRequestException(
            'payment.method_unavailable',
            `Method ${dto.method} is not available for ${payable.currencyCode}`,
            { method: dto.method },
          );
        }

        const attempt = em.create(PaymentAttemptEntity, {
          publicId: randomUUID(),
          payable,
          method: dto.method,
          provider: provider.key,
          providerAccountKey: provider.accountKey,
          status: PaymentAttemptStatus.CREATED,
          amountMinor: payable.amountMinor,
          currencyCode: payable.currencyCode,
          idempotencyKey: dto.idempotencyKey,
          initiatedBy: em.getReference(UserEntity, payer.id),
          // A created attempt the provider call never finished is found
          // and inquired about by the reconciler.
          reconcileAfter: new Date(now.getTime() + RECONCILE_AFTER_MS),
          reconcileChecks: 0,
        });
        em.persist(attempt);
        return { attempt, created: true };
      });
    } catch (error) {
      // Two identical requests raced past the lookup: the loser returns the
      // winner's attempt instead of failing.
      if (error instanceof UniqueConstraintViolationException) {
        const existing = await this.em.fork().findOne(PaymentAttemptEntity, {
          payable: { publicId: payablePublicId },
          idempotencyKey: dto.idempotencyKey,
        });
        if (existing) return { attempt: existing, created: false };
      }
      throw error;
    }
  }

  /**
   * After commit: ask the provider to start the purchase. A definitive
   * refusal fails the attempt; anything else (timeout, outage) leaves it
   * `created` for the reconciler, which inquires by the attempt's public id.
   */
  private async callProvider(attempt: PaymentAttemptEntity): Promise<void> {
    const provider = this.providers.get(attempt.provider);
    if (!provider) return;
    const em = this.em.fork();
    try {
      const action = await provider.initiate({
        attemptPublicId: attempt.publicId,
        amountMinor: attempt.amountMinor,
        currencyCode: attempt.currencyCode,
        description: attempt.payable.description,
        returnUrl: this.config.returnUrl(attempt.publicId),
        eventUrl: this.config.eventUrl(provider.key),
      });
      await em.nativeUpdate(
        PaymentAttemptEntity,
        { id: attempt.id, status: PaymentAttemptStatus.CREATED },
        {
          status: action.redirectUrl
            ? PaymentAttemptStatus.REQUIRES_ACTION
            : PaymentAttemptStatus.PENDING_CONFIRMATION,
          providerPaymentReference: action.providerPaymentReference ?? null,
          redirectUrl: action.redirectUrl ?? null,
          expiresAt: action.expiresAt ?? null,
        },
      );
    } catch (error) {
      if (error instanceof ProviderRejectedError) {
        await this.markFailed(attempt.id, error.failureCode, error.message);
        return;
      }
      this.logger.warn(
        `Initiation of attempt ${attempt.publicId} is uncertain: ${
          (error as Error).message
        }`,
      );
      await em.nativeUpdate(
        PaymentAttemptEntity,
        { id: attempt.id, status: PaymentAttemptStatus.CREATED },
        { failureCode: 'initiation_uncertain' },
      );
    }
  }

  /** Move an open attempt to `failed`. No-op once terminal. */
  async markFailed(
    attemptId: number,
    failureCode: string,
    failureDetail?: string,
  ): Promise<boolean> {
    const changed = await this.em.fork().nativeUpdate(
      PaymentAttemptEntity,
      { id: attemptId, status: { $in: OPEN_ATTEMPT_STATUSES } },
      {
        status: PaymentAttemptStatus.FAILED,
        failureCode: failureCode.slice(0, 64),
        failureDetailSanitized: failureDetail?.slice(0, 255) ?? null,
        redirectUrl: null,
        reconcileAfter: null,
      },
    );
    return changed > 0;
  }

  /**
   * The outcome is unknown: the attempt waits for confirmation, and the
   * reconciler asks again at `reconcileAfter`.
   */
  async markPendingConfirmation(attemptId: number, reconcileAfter: Date) {
    await this.em.fork().nativeUpdate(
      PaymentAttemptEntity,
      {
        id: attemptId,
        status: {
          $in: [
            PaymentAttemptStatus.CREATED,
            PaymentAttemptStatus.REQUIRES_ACTION,
            PaymentAttemptStatus.PENDING_CONFIRMATION,
          ],
        },
      },
      { status: PaymentAttemptStatus.PENDING_CONFIRMATION, reconcileAfter },
    );
  }

  private async view(attemptId: number): Promise<PaymentAttemptView> {
    const attempt = await this.em
      .fork()
      .findOneOrFail(
        PaymentAttemptEntity,
        { id: attemptId },
        { populate: ['payable'] },
      );
    return toPaymentAttemptView(attempt);
  }
}

function attemptNotFound(publicId: string) {
  return new CodedNotFoundException(
    'payment.attempt_not_found',
    `Payment attempt ${publicId} not found`,
  );
}

function notPayer() {
  return new CodedForbiddenException(
    'payment.not_payer',
    'Only the payer can pay or view this payable',
  );
}
