# Payments and Money Movement

**Status:** proposed architecture; not built on the current branch. This document owns
payment collection, provider integration, manual payment evidence, confirmed settlements,
refunds, and payment reconciliation. It does not activate a product milestone or choose a
payment provider. Subscription terms, usage, entitlements, and invoice calculation belong
to [subscription-billing.md](subscription-billing.md).

The `main-billing` prototype is evidence, not a merge base. Its Jibit, Zibal, mock,
card-to-card, and bank-deposit flows demonstrate required capabilities, but its user-owned
orders, client-supplied amounts, generic transactions, and in-process provisioning events
do not satisfy the current agency and reliability contracts.

## Decisions

1. **An invoice is the payable source of truth.** The client chooses a payment method,
   never the amount, currency, product type, or entitlement to provision.
2. **A payment attempt is not a generic transaction.** Provider attempts, confirmed
   settlements, refunds, invoice adjustments, and wallet ledger entries have separate
   meanings and lifecycles.
3. **The agency owns commercial records.** A user is the actor who initiated or reviewed
   an operation; changing membership never transfers invoices or payment history.
4. **Money always carries an explicit currency.** Deployment region, UI locale, agency
   language, and provider denomination never determine the stored currency implicitly.
5. **Only authoritative verification confirms online payment.** Browser redirects and
   callback query parameters are signals to verify, not proof that funds moved.
6. **Provider calls never run inside a database transaction.** Durable local state is
   written first, the external call happens after commit, and uncertainty is reconciled.
7. **All externally delivered input is idempotent.** Initiation requests, callbacks,
   manual approvals, settlement application, refunds, and downstream provisioning tolerate
   retries without duplicating money or access.
8. **Unknown is not failed.** A timeout or unavailable provider leaves an attempt pending
   confirmation; only authoritative evidence produces a terminal result.
9. **Payment success and subscription activation are separate durable transitions.** A
   process crash may delay activation, but cannot lose it or activate twice.
10. **Provider and evidence data are minimized.** Do not store full card numbers, secrets,
    or unsanitized payloads; receipt files remain private objects.
11. **Add financial machinery when observed.** Refund, dispute, allocation, wallet, and
    settlement-report tables arrive with the first real workflow that needs them.

## Vocabulary and boundaries

The word “transaction” is too ambiguous to own a domain table:

| Term | Meaning | Owner |
|---|---|---|
| Database transaction | Atomic PostgreSQL unit of work | persistence layer |
| Invoice | Finalized amount the agency owes | subscription billing |
| Payment attempt | One attempt to collect an invoice through one method/provider | payments |
| Settlement | Verified evidence that funds were received | payments |
| Refund | A distinct movement returning confirmed funds | payments |
| Invoice adjustment/credit | A correction to what is owed | subscription billing |
| Wallet ledger entry | A change to stored-value balance | future wallet capability |
| “Transactions” screen | A combined read model over the relevant records | query/UI layer |

A successful refund does not rewrite the original settlement. A billing credit does not
prove money was returned. A wallet deposit may be caused by a settlement, but the
settlement and ledger entry are still separate records.

For subscription collection, `Invoice` replaces the old `Order`. Introduce a checkout or
order aggregate only when an observed non-invoice workflow needs a cart, several products,
inventory reservation, or another checkout-specific lifecycle. Do not add a polymorphic
`productType + productId + metadata` payable reference.

## Money and currency

Use the shared representation defined in `subscription-billing.md`:

```text
Money
  amountMinor: safe integer
  currencyCode: explicit currency code
```

Amounts are non-negative safe integers in the currency registry's minor unit. Payment
attempt and settlement currency must equal invoice currency. Initial collection requires
the exact outstanding amount; partial payments, split tender, tips, and implicit foreign
exchange are out of scope until a product requirement introduces them.

`IRT` is an explicit supported non-ISO currency code with exponent zero. An adapter for an
IRR-only provider may perform a checked IRT ×10 denomination conversion, but it returns the
canonical invoice currency and amount to the domain. CAD or USD adapters use their own
declared conventions. No adapter selects currency from server location or locale.

## Core model

The complete model describes boundaries. Implement only the records required by the first
approved collection flow.

### Payment attempt

```text
PaymentAttempt
  invoice
  method
  provider?                     # absent for a providerless manual method
  providerAccountKey?
  status:
    created | requires_action | pending_confirmation |
    succeeded | failed | canceled | expired
  amountMinor
  currencyCode
  idempotencyKey
  providerRequestReference?
  providerPaymentReference?
  redirectUrl?                 # short-lived provider URL when required
  expiresAt?
  failureCode?
  failureDetailSanitized?
  initiatedBy?
  confirmedAt?

unique(invoice, idempotencyKey)
unique(provider, providerAccountKey, providerPaymentReference) where reference is not null
```

Every retry is a new attempt. The idempotency key makes retrying the same initiation
request return the existing attempt. Provider references become immutable after being
assigned. Store provider names as stable keys rather than coupling the database schema to
a TypeScript enum that must change for every adapter.

Typical transitions are:

```text
created -> requires_action | pending_confirmation | failed | canceled
requires_action -> pending_confirmation | succeeded | failed | canceled | expired
pending_confirmation -> succeeded | failed | canceled
```

Terminal transitions are monotonic. Repeated verification returns the recorded outcome.
If a provider later contradicts a terminal result, create an operational exception for
reconciliation; do not silently move the row backward. State changes use a row lock or
conditional update, not read-modify-write without concurrency protection.

### Confirmed settlement

A succeeded attempt and a settlement answer different questions: the attempt describes
the interaction; the settlement is the immutable evidence that money arrived.

```text
PaymentSettlement
  invoice
  paymentAttempt
  provider?
  providerSettlementReference?
  settlementKey
  amountMinor
  currencyCode
  occurredAt
  verifiedAt
  verificationSource: provider_api | provider_event | manual_review
  sanitizedMetadata?

unique(paymentAttempt)
unique(settlementKey)
unique(provider, providerSettlementReference) where reference is not null
```

Settlement application locks the attempt and invoice, verifies identity, amount and
currency, inserts the settlement, marks the attempt succeeded, and updates the invoice in
one PostgreSQL transaction. The same transaction writes the durable downstream work that
will apply the subscription transition.

The first version accepts one exact settlement for an invoice. A late success from a
second attempt is still real money: record it, flag it as an overpayment requiring review,
and do not activate the subscription twice. Add a `PaymentAllocation` model only when
partial, combined, or cross-invoice allocation becomes a real requirement.

### Provider event inbox

When a provider sends callbacks or webhooks, retain a small durable inbox:

```text
ProviderEvent
  provider
  providerAccountKey?
  providerEventKey
  paymentAttempt?
  receivedAt
  status: received | processing | processed | needs_review
  attemptCount
  nextAttemptAt?
  payloadSanitized?
  lastErrorCode?

unique(provider, providerAccountKey, providerEventKey)
```

Prefer a provider event ID. If none exists, derive a deterministic key from stable
provider references and event kind; never use receipt time as the deduplication identity.
Store only the sanitized fields needed for audit and recovery.

The HTTP endpoint validates any available signature/source contract, persists the event,
and returns the provider-appropriate acknowledgement quickly. A durable worker performs
authoritative verification. Public callback routes receive no agency authority and expose
no general read or mutation surface.

### Manual payment evidence

Card-to-card and bank-deposit submissions are evidence awaiting review, not settlements:

```text
ManualPaymentEvidence
  paymentAttempt
  method: card_to_card | bank_deposit | ...
  status: pending | approved | rejected
  reportedAmountMinor
  currencyCode
  occurredAt?
  externalReference?
  storageObjectKey
  originalFileNameSanitized
  mediaType
  byteSize
  checksum
  submittedBy
  reviewedBy?
  reviewedAt?
  reviewReason?
```

The evidence is linked to its attempt at submission; an administrator cannot provide a
different payment reference while approving it. The server derives expected amount and
currency from the invoice. Approval is a guarded, audited, idempotent transition that
creates a settlement through the same settlement application service as online payment.

Receipt files use validated content type, size, and file signature, a server-generated
object key, private storage, and short-lived authorized download URLs. Retention and
malware-scanning policy must be resolved before enabling arbitrary document uploads.

Do not confuse this evidence with a customer-facing invoice receipt. A downloadable proof
of purchase is a projection from the finalized invoice and confirmed settlement.

### Refund

Add refunds only when refund policy and an operational owner exist:

```text
Refund
  settlement
  provider?
  amountMinor
  currencyCode
  status: requested | processing | succeeded | failed | manual_required
  reasonCode
  requestedBy
  providerRefundReference?
  idempotencyKey
  completedAt?

unique(settlement, idempotencyKey)
unique(provider, providerRefundReference) where reference is not null
```

Under a lock, the refundable amount is the settlement amount minus succeeded and in-flight
refunds. The provider call occurs outside the transaction. A refund timeout remains
`processing` until inquiry or reconciliation resolves it; blindly submitting another
refund can return money twice. Crediting or voiding the invoice is a separate accounting
decision owned by subscription billing.

Chargebacks and provider disputes are not modeled as refunds. Add their own records and
policy when the first supported provider exposes that workflow.

## Provider port

The domain-facing port is capability-based. An adapter declares its supported currencies,
methods, denomination convention, and optional operations:

```text
PaymentProvider
  key
  capabilities:
    initiate
    verify
    inquire?
    refund?
    verifyEventSignature?
  supportedCurrencies

initiate(expected payment request) -> normalized provider action
verify(provider references)        -> normalized verification result
inquire(provider references)       -> normalized current result
refund(confirmed settlement)       -> normalized refund result
```

The service passes a server-derived expected amount, currency, reference, callback URL,
and payer fields allowed by policy. The adapter owns authentication, signing, exact
provider units, request/response mapping, timeouts, and redaction. Domain services never
branch on Jibit, Zibal, or another provider's result codes.

Provider configuration represents a deployment's available merchant accounts, not the
system currency. Availability means configuration and capability match the invoice; it is
not merely “credentials exist.” Provider health checks must not expose secrets or turn a
temporary outage into a permanent payment failure.

Use dependency-injected provider registration rather than a central constructor that must
inject every adapter. A mock adapter must persist or deterministically recover its state
when used in integration tests; an in-memory map cannot prove callback recovery after a
process restart.

## Online collection flow

```text
agency requests payment for an open invoice
  -> authorize agency and load invoice
  -> derive outstanding amount and currency on the server
  -> short DB transaction creates/returns idempotent PaymentAttempt
  -> call provider after commit
  -> persist provider reference and required browser action
  -> browser visits provider
  -> provider callback/event is persisted idempotently
  -> worker verifies through provider API
  -> short DB transaction records settlement and durable billing transition
  -> dispatcher retries subscription activation until applied
  -> client reads canonical payment/invoice state
```

The browser return route is presentation only. It redirects to a stable frontend route
containing a local attempt reference, never a user-controlled “paid” state. The frontend
polls or revalidates the API and can show “confirming payment” while verification remains
uncertain.

An initiation call can still fail after a provider created a remote purchase but before
the local reference was stored. The provider client reference must therefore be the local
attempt's stable public ID, and a stale-attempt reconciler must inquire by that identity
where supported. Never hold a PostgreSQL transaction open to hide this distributed-systems
boundary.

## Durable downstream effects

Payment settlement and subscription provisioning do not share one process-level atomic
operation. In the settlement transaction, write a durable pending transition such as:

```text
BillingTransition
  sourceType: payment_settlement
  sourceId
  action: activate_subscription | renew_subscription | ...
  status: pending | processing | applied | needs_review
  attemptCount
  nextAttemptAt

unique(sourceType, sourceId, action)
```

The repository's PostgreSQL dispatcher and Bull worker pattern delivers this transition.
The consumer records the source settlement identity and applies it once. EventEmitter may
notify local observers after commit, but it is not the delivery mechanism for money or
entitlement changes.

If this durable-delivery shape is later shared by another domain, extract a generic
outbox. Do not begin by introducing a second messaging infrastructure.

## Reconciliation and recovery

Reconciliation is part of correctness once online collection exists:

- claim stale `created`, `requires_action`, and `pending_confirmation` attempts;
- inquire using durable provider references where the provider supports it;
- verify rather than re-initiate an uncertain payment;
- retry unprocessed provider events and durable billing transitions;
- surface missing references, amount/currency mismatches, duplicate successes, and
  contradictory provider responses to an operator queue;
- compare provider settlement reports only when the selected provider supplies them and
  operational volume justifies the integration.

Workers use bounded retries and a `nextAttemptAt`; “needs review” is durable state, not a
log line. Reconciliation repairs projections and resumes transitions. It never fabricates
a successful settlement without authoritative provider or manual-review evidence.

## Authorization, privacy, and audit

Agency-facing invoice and payment routes use `AgencyScoped`; the agency comes from the
membership context, never a path parameter or request body. A caller may read or initiate
payment only for an invoice belonging to that agency.

Manual review, exceptional settlement handling, and refunds are platform operations with
explicit permissions. Record actor, timestamp, reason, old state, and new state. Do not
offer an unrestricted “set transaction status” endpoint.

Never store full PAN, CVV, provider credentials, access tokens, or complete unsanitized
provider responses. A masked PAN may be retained only when operationally useful. Logs use
local public IDs and sanitized provider references; receipt URLs and tokens are excluded.

## API shape

Exact routes follow implementation-time conventions, but the boundary should resemble:

```text
POST /invoices/:publicId/payment-attempts
  body: method, idempotencyKey
  # no amount, currency, agency ID, product type, or entitlement metadata

GET /payment-attempts/:publicId
  # agency-scoped canonical state

POST /payment-attempts/:publicId/manual-evidence
  # multipart evidence attached to this exact attempt

POST /payment-provider-events/:provider
  # narrow public provider endpoint; no general mutation capability

POST /admin/manual-payment-evidence/:publicId/approve
POST /admin/manual-payment-evidence/:publicId/reject
POST /admin/payment-settlements/:publicId/refunds
```

Use opaque public identifiers at external boundaries. DTOs use the repository's validation
pipes, coded errors, and bounded pagination. A “transactions” endpoint may merge
settlements and refunds into a chronological response, but it remains a query projection
rather than a writable generic transaction resource.

## Reuse and replacement from `main-billing`

Reuse selectively:

- the provider-adapter direction and normalized responses;
- Jibit and Zibal request/verification knowledge after checking current provider contracts;
- separate online, mock, card-to-card, and bank-deposit capabilities;
- server-side verification and the concept of multiple attempts;
- manual evidence upload and review as a product flow.

Replace rather than port:

- `OrderEntity` for subscription purchases; use the finalized invoice;
- user ownership; all commercial records are agency-owned;
- client-supplied amount, currency, product type, and untyped product metadata;
- decimal JavaScript money without currency;
- the generic `TransactionEntity` containing payment, refund, adjustment, fee, and bonus;
- mutable status endpoints without transition guards;
- receipt rows linked only by a caller-supplied client reference;
- provider HTTP calls inside database transactions;
- provider-specific callback branches in one large controller;
- in-process payment-success provisioning;
- hardcoded IRT/Toman assumptions outside the relevant adapter;
- provider refs without uniqueness and callback processing without a durable inbox;
- public receipt URLs and storage paths built from user filenames.

If wallet functionality returns, design its agency/user ownership and accounting policy
separately. A wallet needs a concurrency-safe append-only ledger and derived balance; it
must not reuse `PaymentAttempt` as its ledger.

## Implementation order

| Slice | Trigger | Minimum new records |
|---|---|---|
| 1. Invoice payable | first approved monetary charge | `Invoice`, `InvoiceLine` in subscription billing |
| 2. Payment core | first collection workflow | `PaymentAttempt`, `PaymentSettlement`, durable billing transition |
| 3. First online provider | provider selected and contract verified | adapter; `ProviderEvent` when callbacks are used |
| 4. Manual payment | manual collection enters operations | `ManualPaymentEvidence` and private upload/review flow |
| 5. Refund | refund policy and operator exist | `Refund` and provider/manual fulfillment |
| 6. Extended reconciliation | observed volume or provider reports require it | report/import records only if needed |
| 7. Wallet | stored value becomes approved scope | separate wallet and ledger architecture |

Online and manual collection can swap order. Do not build every provider, refund, wallet,
or report integration for the first slice.

## Verification requirements

Use PostgreSQL-backed integration tests where uniqueness or concurrency is part of the
contract:

- the initiation API accepts no client-supplied amount or currency;
- two identical initiation requests create one attempt and return the same result;
- a payment cannot cross agency ownership boundaries;
- duplicate callbacks create one provider event, one settlement, and one downstream
  transition;
- a mismatched verified amount, currency, merchant account, or provider reference never
  settles the invoice;
- two concurrent success paths cannot settle or activate the invoice twice;
- a timeout stays pending and reconciliation can later resolve it;
- a crash after settlement commit leaves subscription activation retryable;
- manual evidence cannot be approved against another attempt and repeat approval is
  idempotent;
- refund retries cannot exceed the remaining refundable amount;
- exact IRT↔IRR denomination conversion and CAD/USD minor-unit behavior are tested inside
  their adapters;
- receipt objects reject invalid content and remain unavailable without authorization.

An in-memory provider or database cannot prove restart recovery, partial uniqueness, row
locking, or durable delivery.

## Open product and operational decisions

This architecture deliberately does not decide:

- the first provider or merchant account in each market;
- which currencies the first catalog offers;
- online, manual, or both as the first collection method;
- whether partial payments or overpayments may be allocated automatically;
- invoice due dates, payment expiry, grace, and retry cadence;
- refund eligibility, approval roles, fees, and accounting treatment;
- receipt retention, malware scanning, and reviewer service level;
- provider settlement-report availability and reconciliation ownership;
- chargeback/dispute policy;
- whether a wallet is product scope.

Resolve these before implementing the affected slice, not before implementing unrelated
subscription or usage behavior.
