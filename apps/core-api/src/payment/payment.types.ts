import type { EntityManager } from '@mikro-orm/core';

export interface CreatePayableInput {
  /** A key registered with `registerPayableHandler`. */
  purpose: string;
  /** Derived by the domain on the server; never taken from a client. */
  amountMinor: number;
  currencyCode: string;
  payerUserId: number;
  expiresAt?: Date;
  /** Relative path the attempt page links back to, e.g. `/orders/123`. */
  returnPath: string;
  description: string;
}

/** What a purpose's handler receives once its payable is settled. */
export interface PayableSettledEvent {
  payablePublicId: string;
  /** Stable identity of the settlement: the handler must be idempotent on it. */
  settlementId: string;
  amountMinor: number;
  currencyCode: string;
  settledAt: Date;
}

/**
 * Applies a settlement to the domain. It runs inside the transaction that
 * marks the effect applied, so a domain effect written through `em` commits
 * exactly once with it. It must not call external services; anything
 * outward-facing belongs to the domain's own durable delivery.
 */
export type PayableSettledHandler = (
  event: PayableSettledEvent,
  em: EntityManager,
) => Promise<void>;
