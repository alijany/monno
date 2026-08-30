/**
 * Where an outbound request died when the remote never answered.
 *
 * The distinction is the whole reason this type exists, and it is a safety
 * boundary rather than a diagnostic nicety:
 *
 * - `connect` — the proxy handshake, DNS, TCP or TLS failed, so **not one byte
 *   of the request reached the remote**. Repeating it cannot duplicate
 *   anything.
 * - `inflight` — the request was written and the outcome is genuinely unknown.
 *   On this API variant a published post cannot be deleted and a DM cannot be
 *   unsent, so this must never be retried automatically.
 *
 * Anything ambiguous is `inflight`: the cost of being wrong is asymmetric. A
 * `connect` that was really `inflight` can duplicate a permanent public post;
 * an `inflight` that was really `connect` only asks a person to look at
 * Instagram before re-arming.
 */
export type OutboundPhase = 'connect' | 'inflight';

/**
 * A transport failure below the application: the remote never got to answer.
 *
 * Thrown by the outbound response interceptor *instead of* the raw axios
 * error, and only when there is no response at all. When the remote did answer
 * — any status — the original error is rethrown untouched so existing status
 * and stage classification keeps working.
 */
export class OutboundTransportError extends Error {
  constructor(
    readonly phase: OutboundPhase,
    message: string,
    /** The underlying error's code, when Node gave one. For logs only. */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'OutboundTransportError';
  }
}
