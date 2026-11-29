import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { UserEntity } from 'src/user/user.entity';
import { PayableEntity } from './entities/payable.entity';
import {
  PAYABLE_DESCRIPTION_MAX,
  PayableStatus,
  isSupportedCurrency,
} from './payment.constants';
import type {
  CreatePayableInput,
  PayableSettledHandler,
} from './payment.types';

const PURPOSE_PATTERN = /^[a-z][a-z0-9_.-]{0,63}$/;

/**
 * The domain-facing side of the payment core: a domain creates a payable for
 * a server-derived amount, may cancel it, and registers the handler that is
 * told — durably, exactly once — when it is paid.
 */
@Injectable()
export class PayableService {
  private readonly logger = new Logger(PayableService.name);
  private readonly handlers = new Map<string, PayableSettledHandler>();

  constructor(private readonly em: EntityManager) {}

  /**
   * Register the settlement handler for `purpose`. Call it from the domain
   * module's `onModuleInit`, so it is in place before any worker runs.
   */
  registerPayableHandler(purpose: string, handler: PayableSettledHandler) {
    if (!PURPOSE_PATTERN.test(purpose)) {
      throw new Error(`Invalid payable purpose key "${purpose}"`);
    }
    if (this.handlers.has(purpose)) {
      throw new Error(`Payable purpose "${purpose}" registered twice`);
    }
    this.handlers.set(purpose, handler);
  }

  handlerFor(purpose: string): PayableSettledHandler | undefined {
    return this.handlers.get(purpose);
  }

  /**
   * Create a payable inside the caller's transaction (`em`), so the domain
   * record that owns it and the payable commit together.
   */
  async createPayable(
    input: CreatePayableInput,
    em: EntityManager,
  ): Promise<PayableEntity> {
    if (!this.handlers.has(input.purpose)) {
      throw new Error(`No handler registered for purpose "${input.purpose}"`);
    }
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
      throw new Error('amountMinor must be a positive safe integer');
    }
    if (!isSupportedCurrency(input.currencyCode)) {
      throw new Error(`Unsupported currency "${input.currencyCode}"`);
    }
    if (!isSafeReturnPath(input.returnPath)) {
      throw new Error('returnPath must be a same-site relative path');
    }
    const description = input.description.trim();
    if (!description || description.length > PAYABLE_DESCRIPTION_MAX) {
      throw new Error(
        `description must be 1-${PAYABLE_DESCRIPTION_MAX} characters`,
      );
    }

    const payable = em.create(PayableEntity, {
      publicId: randomUUID(),
      purpose: input.purpose,
      amountMinor: input.amountMinor,
      currencyCode: input.currencyCode,
      payer: em.getReference(UserEntity, input.payerUserId),
      status: PayableStatus.OPEN,
      expiresAt: input.expiresAt ?? null,
      returnPath: input.returnPath,
      description,
    });
    em.persist(payable);
    await em.flush();
    return payable;
  }

  /** Cancel an open payable. Idempotent; refused once it is settled. */
  async cancelPayable(publicId: string): Promise<PayableEntity> {
    return this.em.fork().transactional(async (em) => {
      const payable = await em.findOne(
        PayableEntity,
        { publicId },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!payable) {
        throw new CodedNotFoundException(
          'payment.payable_not_found',
          `Payable ${publicId} not found`,
        );
      }
      if (payable.status === PayableStatus.SETTLED) {
        throw new CodedConflictException(
          'payment.payable_settled',
          'A settled payable cannot be canceled',
        );
      }
      if (payable.status === PayableStatus.OPEN) {
        payable.status = PayableStatus.CANCELED;
      }
      return payable;
    });
  }

  /** Expire every open payable past its `expiresAt`. A worker step. */
  async expireDue(now = new Date()): Promise<number> {
    return this.em
      .fork()
      .nativeUpdate(
        PayableEntity,
        { status: PayableStatus.OPEN, expiresAt: { $lte: now } },
        { status: PayableStatus.EXPIRED },
      );
  }
}

/** A path on this site: starts with one `/`, no scheme, no `//` or `\`. */
export function isSafeReturnPath(path: string): boolean {
  return (
    typeof path === 'string' &&
    path.length <= 512 &&
    /^\/(?![/\\])[^\s\\]*$/.test(path)
  );
}
