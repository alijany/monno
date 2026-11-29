/**
 * Payment core vocabulary. See `README.md` in this folder for the lifecycle
 * each status belongs to and why the records are separate.
 */

export enum PayableStatus {
  OPEN = 'open',
  SETTLED = 'settled',
  CANCELED = 'canceled',
  EXPIRED = 'expired',
}

export enum PaymentAttemptStatus {
  CREATED = 'created',
  REQUIRES_ACTION = 'requires_action',
  PENDING_CONFIRMATION = 'pending_confirmation',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  CANCELED = 'canceled',
  EXPIRED = 'expired',
}

/** Attempt statuses that can still move; everything else is terminal. */
export const OPEN_ATTEMPT_STATUSES = [
  PaymentAttemptStatus.CREATED,
  PaymentAttemptStatus.REQUIRES_ACTION,
  PaymentAttemptStatus.PENDING_CONFIRMATION,
];

export enum ProviderEventStatus {
  RECEIVED = 'received',
  PROCESSING = 'processing',
  PROCESSED = 'processed',
  NEEDS_REVIEW = 'needs_review',
}

export enum PaymentEffectStatus {
  PENDING = 'pending',
  APPLIED = 'applied',
  NEEDS_REVIEW = 'needs_review',
}

export enum SettlementVerificationSource {
  PROVIDER_API = 'provider_api',
  PROVIDER_EVENT = 'provider_event',
  MANUAL_REVIEW = 'manual_review',
}

/**
 * Why a record is waiting for an operator. Durable state, never a log line:
 * `GET /admin/payments/needs-review` lists every row that carries one.
 */
export enum PaymentReviewReason {
  AMOUNT_MISMATCH = 'amount_mismatch',
  CURRENCY_MISMATCH = 'currency_mismatch',
  REFERENCE_MISMATCH = 'reference_mismatch',
  ACCOUNT_MISMATCH = 'account_mismatch',
  /** Money arrived for a payable that had already expired. */
  PAYABLE_EXPIRED = 'payable_expired',
  PAYABLE_CANCELED = 'payable_canceled',
  /** A second settlement for a payable another attempt already settled. */
  PAYABLE_ALREADY_SETTLED = 'payable_already_settled',
  /** A provider contradicted a terminal attempt. */
  CONTRADICTED = 'contradicted',
  /** An event that names no attempt we know. */
  UNKNOWN_ATTEMPT = 'unknown_attempt',
  /** Reconciliation could not reach an authoritative answer in its budget. */
  UNRESOLVED = 'unresolved',
  /** The effect handler kept failing. */
  HANDLER_FAILED = 'handler_failed',
  /** A settlement for a purpose with no registered handler. */
  NO_HANDLER = 'no_handler',
}

/**
 * Supported currencies and their minor-unit exponent. `IRT` (toman) is a
 * deliberate non-ISO code with exponent 0; converting to rial belongs inside
 * an adapter for an IRR-only provider, never here.
 */
export const CURRENCY_EXPONENTS: Readonly<Record<string, number>> = {
  IRT: 0,
  IRR: 0,
  USD: 2,
  CAD: 2,
  EUR: 2,
};

export const isSupportedCurrency = (code: string) =>
  Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENTS, code);

export const PAYABLE_DESCRIPTION_MAX = 120;

/** The Bull queue that carries every payment worker job. */
export const PAYMENT_QUEUE = 'payments';

export enum PaymentJob {
  PROCESS_EVENTS = 'process-events',
  DISPATCH_EFFECTS = 'dispatch-effects',
  RECONCILE_ATTEMPTS = 'reconcile-attempts',
  EXPIRE_PAYABLES = 'expire-payables',
}

/** Bounded retries for every worker; `nextAttemptAt` carries the backoff. */
export const MAX_EVENT_ATTEMPTS = 8;
export const MAX_EFFECT_ATTEMPTS = 10;
export const MAX_RECONCILE_CHECKS = 12;

/** First retry after 15 s, doubling, capped at one hour. */
export function retryDelayMs(attemptCount: number): number {
  return Math.min(15_000 * 2 ** Math.max(0, attemptCount - 1), 3_600_000);
}

/** How long an attempt may sit before the reconciler asks the provider. */
export const RECONCILE_AFTER_MS = 2 * 60_000;

/** How many due rows one worker pass takes. */
export const WORKER_BATCH_SIZE = 25;
