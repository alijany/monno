/**
 * The provider port (docs: payments-and-money-movement §Provider port).
 *
 * Capability-based: an adapter declares what it supports and owns everything
 * provider-specific — authentication, signing, exact units (an IRR-only
 * gateway converts IRT ×10 inside the adapter), request/response mapping,
 * timeouts and redaction. The core never branches on a provider's own result
 * codes; it only sees the normalized shapes below.
 */

/** What the core asks a provider to collect. Every field is server-derived. */
export interface ExpectedPayment {
  /** The attempt's public id, sent to the provider as its client reference. */
  attemptPublicId: string;
  amountMinor: number;
  currencyCode: string;
  description: string;
  /** Absolute URL of `GET /payments/return/:attemptPublicId`. */
  returnUrl: string;
  /** Absolute URL of `POST /payment-provider-events/:provider`. */
  eventUrl: string;
}

export interface ProviderAction {
  /** Assigned by the provider; immutable once stored. */
  providerPaymentReference?: string;
  /** Where to send the payer, when the method needs a browser step. */
  redirectUrl?: string;
  expiresAt?: Date;
}

/** References the core holds for an attempt, for verification and inquiry. */
export interface ProviderPaymentRefs {
  attemptPublicId: string;
  providerPaymentReference?: string | null;
  amountMinor: number;
  currencyCode: string;
}

/**
 * The provider's authoritative answer, normalized. `pending` means unknown —
 * never failure. `not_found` is only meaningful for inquiry by client
 * reference, when initiation may never have reached the provider.
 */
export type ProviderVerification =
  | {
      outcome: 'succeeded';
      /** What the provider says was collected, in canonical units. */
      amountMinor: number;
      currencyCode: string;
      providerPaymentReference: string;
      providerAccountKey: string;
      providerSettlementReference?: string;
      occurredAt: Date;
      sanitizedMetadata?: Record<string, string | number | boolean>;
    }
  | { outcome: 'failed'; failureCode: string; failureDetail?: string }
  | { outcome: 'pending' }
  | { outcome: 'not_found' };

/** An incoming callback/webhook, parsed and (where supported) signature-checked. */
export interface ParsedProviderEvent {
  providerAccountKey: string;
  /** The provider's event id, or a deterministic key from stable references and the kind. */
  providerEventKey: string;
  attemptPublicId?: string;
  providerPaymentReference?: string;
  payloadSanitized?: Record<string, string | number | boolean>;
}

export interface ProviderEventRequest {
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, unknown>;
  body: unknown;
}

/**
 * Thrown by an adapter when the provider refused definitively (a validation
 * error, a disabled merchant). Anything else an adapter throws — a timeout, a
 * 5xx, a network error — is treated as unknown.
 */
export class ProviderRejectedError extends Error {
  constructor(readonly failureCode: string, message = failureCode) {
    super(message);
    this.name = 'ProviderRejectedError';
  }
}

export interface PaymentProvider {
  /** Stable key stored on attempts and used in `/payment-provider-events/:provider`. */
  readonly key: string;
  /** The `method` values a payer may choose that this provider serves. */
  readonly methods: readonly string[];
  readonly supportedCurrencies: readonly string[];
  /** The merchant account new attempts are made against. */
  readonly accountKey: string;

  /** Whether configuration and capability allow new attempts now. */
  isAvailable(): boolean;

  initiate(expected: ExpectedPayment): Promise<ProviderAction>;
  verify(refs: ProviderPaymentRefs): Promise<ProviderVerification>;
  /** Optional: ask by client reference about an attempt in an unknown state. */
  inquire?(refs: ProviderPaymentRefs): Promise<ProviderVerification>;
  /**
   * Validate any signature/source contract and extract the event identity.
   * `null` refuses the request (answered 400) and nothing is stored.
   */
  parseEvent(request: ProviderEventRequest): ParsedProviderEvent | null;
}
