import { IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { createValidationPipe } from 'src/libs/error/error.pipe.validation';
import { CURRENCY_EXPONENTS } from '../payment.constants';
import type { PaymentAttemptEntity } from '../entities/payment-attempt.entity';
import type { PayableStatus, PaymentAttemptStatus } from '../payment.constants';

/**
 * Everything a payer may say when starting a payment. Amount, currency,
 * payer and purpose all come from the payable on the server; a body that
 * carries any of them is refused, not silently stripped.
 */
export class InitiatePaymentDto {
  @IsString()
  @MaxLength(32)
  @Matches(/^[a-z][a-z0-9_]*$/)
  method: string;

  @IsUUID()
  idempotencyKey: string;
}

/** Refuses unknown properties instead of stripping them. */
export const initiationPipes = [
  createValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
];

export interface PaymentAttemptView {
  publicId: string;
  status: PaymentAttemptStatus;
  method: string;
  /** Present only while the payer still has to visit the provider. */
  redirectUrl?: string;
  failureCode?: string;
  payable: {
    publicId: string;
    status: PayableStatus;
    amountMinor: number;
    currencyCode: string;
    /** Minor-unit exponent of `currencyCode`, so a client never keeps its own table. */
    currencyExponent: number;
    description: string;
    returnPath: string;
  };
}

export function toPaymentAttemptView(
  attempt: PaymentAttemptEntity,
): PaymentAttemptView {
  const payable = attempt.payable;
  return {
    publicId: attempt.publicId,
    status: attempt.status,
    method: attempt.method,
    redirectUrl:
      attempt.status === 'requires_action'
        ? attempt.redirectUrl ?? undefined
        : undefined,
    failureCode: attempt.failureCode ?? undefined,
    payable: {
      publicId: payable.publicId,
      status: payable.status,
      amountMinor: payable.amountMinor,
      currencyCode: payable.currencyCode,
      currencyExponent: CURRENCY_EXPONENTS[payable.currencyCode] ?? 0,
      description: payable.description,
      returnPath: payable.returnPath,
    },
  };
}
