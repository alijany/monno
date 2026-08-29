# Agency Subscriptions, Entitlements, Usage, and Billing

**Status:** proposed architecture; not built on the current branch. This document owns
the intended boundaries and implementation order for agency subscriptions, entitlements,
usage metering, invoices, and payment collection. It does not activate E6 or change MVP
scope; `docs/product/mvp.md` remains authoritative for priority.

The earlier prototypes live on `main-subscription` and `main-billing`. They are useful
reference material, not merge bases: they predate the current agency authorization chain,
localized routes, lead scope, and more than one hundred commits of product work.

## Decisions

1. **The agency is the subscriber.** Users are actors inside an agency. Membership
   changes never transfer usage, invoices, or the contract.
2. **A service period is exactly 30 days.** It is not a Gregorian or Jalali calendar
   month. Store UTC instants and define `periodEnd = periodStart + 30 × 24 hours`.
3. **Normal renewal preserves its anchor.** A late scheduler starts the next period at
   the previous `periodEnd`, not at the time the scheduler ran. Reactivation after a
   subscription has ended creates a new anchor at the effective reactivation time.
4. **An auditable usage source is mandatory; a generic usage ledger is not.** An existing
   domain row such as a qualified lead can be the source of truth. Introduce
   `UsageEvent` only when domain rows no longer express metering cleanly.
5. **A materialized usage counter is optional.** Query authoritative rows until an
   observed hard limit or read volume requires atomic counter enforcement.
6. **Activated plan versions and finalized invoices are immutable.** Corrections create
   a new version, invoice adjustment, or usage reversal instead of rewriting history.
7. **Membership permission, agency operational status, and paid entitlement are three
   independent access axes.** A request must satisfy every applicable axis.
8. **Payment providers are adapters.** Subscription and invoice policy do not depend on a
   specific gateway, redirect flow, or provider currency convention. Payment collection
   and money movement follow [payments-and-money-movement.md](payments-and-money-movement.md).
9. **Deployment location, UI locale, customer market, and billing currency are
   independent.** Never infer invoice currency from the server region, request locale, or
   agency language.
10. **Use the repository's durable-work pattern before inventing infrastructure.**
   PostgreSQL owns durable state; a dispatcher claims due rows and Bull performs work.
   Extract a generic outbox only after more than one domain needs it.
11. **Build from observed requirements.** The complete model below is a direction, not a
    list of tables to create in one task.

## Fit with the existing repository

The repository already has deliberate answers that this capability must extend:

- Agency routes use `AgencyScoped`: authentication → context resolution → membership
  permission → suspension policy.
- Quotas such as Meta's publish and reply limits are counted from the domain rows that
  prove the action occurred, rather than mutable counter columns.
- PostgreSQL holds scheduled publishing state; a periodic dispatcher claims rows and
  hands them to Bull. Redis is not the durable schedule.
- Existing tour prices use integer amounts with MikroORM `BigIntType('number')` and
  `IRT`. Billing reuses the integer storage mechanism but is explicitly multi-currency.
- Async UI and API conventions remain those of the owning app guides; billing does not
  create a parallel frontend data pattern.

These precedents are defaults. Depart from one only when the new requirement explains
why it cannot provide the needed correctness.

## Access model: permission is not entitlement

The three access questions are different:

| Axis | Question | Existing/new owner |
|---|---|---|
| Membership permission | May this user perform this act for this agency? | `AgencyPermission` and `AgencyPermissionsGuard` |
| Operational status | Has the platform suspended this agency? | `AgencyStatus` and `AgencySuspensionGuard` |
| Commercial entitlement | Does this agency's contract include this capability or quantity? | subscription/entitlement module |

Do not put plan features into `AgencyPermission`. An owner may have `POST_WRITE` while
the agency's plan lacks publishing; a plan may include publishing while a member lacks
`POST_WRITE`. Both requests must fail, for different reasons.

The route chain becomes, when a route declares an entitlement:

```text
JwtAuthGuard
  -> AgencyContextGuard
  -> AgencyPermissionsGuard
  -> AgencySuspensionGuard
  -> AgencyEntitlementGuard
```

`AgencyScoped` remains the single decorator that installs the complete chain so a route
cannot accidentally install half of it. A second metadata decorator declares the
commercial requirement:

```ts
@AgencyScoped(AgencyPermission.POST_WRITE)
@RequireEntitlement(AgencyFeature.PLANNER_PUBLISH)
```

The entitlement guard is appropriate for boolean/static access. Numeric hard limits use
an explicit atomic domain operation, not a read-only guard. Background workers have no
HTTP guard and must call the same entitlement/usage service explicitly before a gated
action.

`past_due` remains a `SubscriptionStatus`, never an `AgencyStatus`. Suspension is a
platform/compliance stop; past-due behavior is a commercial grace policy. The entitlement
resolver can reduce paid capabilities while past due without changing whether the agency
is approved or publicly listed. Unknown features and subscription states fail closed for
paid capabilities.

## Thirty-day periods

Each subscription owns its anchor. Do not derive a period from a global calendar or from
`floor(now / 30 days)` because agencies can start on different instants.

```text
Subscription
  currentPeriodStart = 2026-08-29T10:00:00Z
  currentPeriodEnd   = 2026-09-28T10:00:00Z

next period
  start = previous end
  end   = start + 30 days
```

Periods are half-open: `start <= occurredAt < end`. An event exactly at `periodEnd`
belongs to the next period.

The product must call this «دوره ۳۰ روزه» / “30-day period”, not «ماه» / “month”. The UI
may format both boundary dates in the viewer's Jalali or Gregorian calendar, but the
calendar changes presentation, not duration.

## Catalog and contract model

Create the catalog when the first real subscription contract needs it, not for the free
meter alone.

`Plan` is a stable product identity (`starter`, `growth`, `pro`). `PlanVersion` is the
immutable set of terms assigned to a subscription.

```text
Plan
  code (unique, stable)
  name
  archivedAt?

PlanVersion
  plan
  version (unique within plan)
  status: draft | active | retired
  currencyCode
  durationDays = 30
  activatedAt?
```

Publishing changed terms creates a new version. `retired` means unavailable to new
subscriptions; it does not invalidate existing subscriptions. This preserves negotiated
and grandfathered contracts.

Price and access remain separate:

```text
PriceComponent
  planVersion
  type: recurring | metered | one_time
  amountMinor
  billingTiming: in_advance | in_arrears
  meterKey?
  includedQuantity?

Feature
  key (unique and stable, e.g. planner.publish)
  valueType: boolean | integer | string

PlanEntitlement
  planVersion
  feature
  value
  enforcement: hard | soft | overage
  meterKey?
```

Do not implement every price type before a contract uses it. A fixed-price plan initially
needs only its recurring component; metered components arrive with actual overage billing.

### Currency and money representation

One plan version, subscription, invoice, and payment attempt uses one explicit currency;
line items in different currencies never share an invoice. The same logical package may
have separate plan versions/prices for `IRT`, `CAD`, `USD`, or another supported currency.
Selecting one is a catalog/contract decision, not a deployment setting.

Store money as an integer in the currency's minor unit:

```text
Money
  amountMinor: integer
  currencyCode: CAD | USD | EUR | IRR | IRT | ...
```

The currency registry owns the exponent used to turn a display amount into
`amountMinor`: CAD/USD use exponent 2 (cents), IRR uses 0, and the project's non-ISO `IRT`
code also uses 0 (integer toman). Thus `CAD 12.34` is stored as `1234`, while
`IRT 120000` is stored as `120000`. Never infer the exponent from locale or provider
response data.

Use the repository's `BigIntType('number')` storage mechanism initially and reject values
that are not `Number.isSafeInteger`. If observed amounts can exceed JavaScript's safe
integer range, migrate the shared money representation to `bigint` or decimal strings
consistently rather than introducing silent precision loss.

Each payment adapter declares the currencies it accepts and converts only the exact unit
convention required by that provider. For example, an IRT invoice sent to an IRR-only
Iranian gateway uses an explicit, checked ×10 denomination conversion in that adapter.
No implicit foreign-exchange conversion is part of this architecture; if charging an
invoice in a different currency is later required, record an explicit conversion quote,
rate, source, and timestamp rather than changing the invoice amount.

An optional `EntitlementOverride` changes one feature or limit for one subscription with
an effective range, author, and reason. It supports negotiated agency terms without
one-off plan rows or agency-ID conditionals in feature code.

### Subscription lifecycle

```text
Subscription
  agency
  planVersion
  status: trialing | active | past_due | paused | ended
  startedAt
  currentPeriodStart
  currentPeriodEnd
  trialEndsAt?
  cancelAt?
  endedAt?
```

There must be at most one non-ended subscription per agency. A normal `@Unique` cannot
express that rule because ended history must coexist. Add and review an explicit partial
unique index in the generated migration, conceptually:

```sql
CREATE UNIQUE INDEX subscription_one_live_per_agency
ON subscription (agency_id)
WHERE status <> 'ended';
```

`cancelAt` and `ended` are different: a subscription scheduled to cancel stays active
until the boundary. A future change is an auditable row rather than `pendingPlan` fields:

```text
SubscriptionChange
  subscription
  targetPlanVersion
  effectiveAt
  status: scheduled | applied | canceled
  requestedBy
  requestedAt
```

Upgrade/downgrade behavior is product policy, not a price comparison. Proration is a
calculation that produces invoice adjustment lines, not an independent financial source
of truth.

## Metering maturity ladder

Metering grows through three levels. Do not skip directly to the last one.

### Level 0: authoritative domain rows

Use this while one domain entity unambiguously proves each unit of usage. For E3, build
`LeadEntity` first and preserve at least:

```text
Lead
  agency
  qualifiedAt?
  source chain
  current status
  billingExclusion/adjudication?   # only when disputes enter scope
```

The first qualified-lead meter is a bounded `count(*)` over `qualifiedAt` for the active
30-day period. The timestamp remains stable when the lead moves through later operational
statuses. When disputes enter scope, the adjudication contract decides whether an
excluded lead remains in gross usage and is credited on the invoice, or is excluded from
billable usage; do not infer that rule from the current status label.

This matches existing publish/reply quota practice and adds zero billing tables.

### Level 1: generic append-only usage events

Introduce `UsageMeter` and `UsageEvent` when one of these is observed:

- a meter has no durable domain entity;
- several domains need the same metering/reporting contract;
- corrections and replay cannot be expressed safely from current domain history;
- invoice calculation needs a stable generic usage feed.

```text
UsageMeter
  key (unique and immutable)
  aggregation: count | sum
  description

UsageEvent
  agency
  subscription?
  meterKey
  quantity
  occurredAt
  idempotencyKey (unique)
  sourceType?
  sourceId?
  correctionOf?
  metadata?
```

An idempotency key comes from the domain identity, for example
`qualified-lead:893`, not from one delivery attempt. Retrying a worker inserts nothing.
Corrections append a reversal event referencing the original; they do not delete history.

Meter key and aggregation are immutable because changing them would reinterpret old
events. Add `max` or unique aggregation only when a real metric needs it.

At this level, reports still aggregate authoritative rows/events with bounded queries.
There is no `UsageBucket`, reset job, or reconciliation job.

### Level 2: materialized bucket for a hard quota

Add a projection only when the first real hard limit requires an atomic decision or
measured read load makes aggregation inadequate:

```text
UsageBucket
  subscription
  meterKey
  periodStart
  periodEnd
  limit?                  # null means unlimited
  enforcement
  consumed
  reserved

unique(subscription, meterKey, periodStart)
```

A new period creates a new bucket. Old buckets are never reset or reused. `UsageEvent` or
the declared domain rows remain authoritative; the bucket is a rebuildable projection.

Do not add a `version` column unless optimistic locking actually uses it. A conditional
update is sufficient for one hard counter:

```sql
UPDATE usage_bucket
SET consumed = consumed + :quantity
WHERE id = :bucket_id
  AND ("limit" IS NULL OR consumed + reserved + :quantity <= "limit")
RETURNING consumed, "limit";
```

No returned row means quota refusal. This works across API replicas without a Redis lock.
For a database-local action, idempotency identity, conditional consumption, the domain
write, the usage event, and threshold records share one PostgreSQL transaction.

`check()` remains advisory for UI. Only `consume()` authorizes a hard-limited action:

```text
check(...)    # current display; never final authorization
consume(...)  # atomic database-local action
reserve(...)  # hold before an external side effect
commit(...)   # reservation became actual usage
release(...)  # failed/canceled reservation
```

### External hard limits: reserve, commit, release

Do not hold a database transaction open while calling Meta or another provider. When an
external action is genuinely hard-limited, add `UsageReservation`:

```text
UsageReservation
  bucket
  idempotencyKey (unique)
  quantity
  status: pending | committed | released
  expiresAt
  sourceType
  sourceId
```

1. Atomically add quantity to `reserved` if the limit permits it.
2. Commit the short transaction.
3. Call the external provider.
4. On confirmed success, move quantity from `reserved` to `consumed`, append usage, and
   commit the reservation.
5. On confirmed failure, subtract it from `reserved` and release the reservation.
6. For an expired pending reservation, query durable domain/provider state before release;
   timeout alone does not prove that the external action failed.

This table and its reconciler do not exist until such an operation exists.

## Enforcement and thresholds

Each numeric entitlement declares behavior:

| Policy | Behavior at the included limit | Appropriate use |
|---|---|---|
| `hard` | Refuse through atomic consume/reserve | A contractual seat or expensive action cap |
| `soft` | Continue and surface/notify the crossing | Operational warning where blocking harms the customer |
| `overage` | Continue and add billable excess | Qualified leads or another outcome charge |

Qualified leads should not disappear when an included quota ends. If limited, they are
`soft` or `overage`, never `hard`, unless a later explicit product decision changes that.

At Level 0/1, a bounded query determines whether a threshold was crossed. At Level 2,
record each materialized crossing once:

```text
UsageThresholdCrossing
  bucket
  thresholdKey
  thresholdValue
  crossedAt

unique(bucket, thresholdKey)
```

Use `INSERT ... ON CONFLICT DO NOTHING`; only the insertion winner schedules a
notification. Raw usage does not emit one notification per event.

### Reconciliation, only with projections

When buckets exist, a job recomputes `consumed` from authoritative usage for completed
or safely locked periods. For the active period it locks the bucket before repair.
`reserved` is not derived from committed usage: reconcile it separately from pending
reservation rows, and never overwrite live reservations with an event aggregate.

A mismatch is an operational signal and is repaired from the authoritative source; usage
history is never rewritten to match a projection.

## Durable asynchronous work

The repository currently uses EventEmitter for local notification plumbing and a durable
PostgreSQL → dispatcher → Bull pattern for scheduled publishing. Follow the latter when a
failure could strand money or access:

```text
transaction writes durable state/status
  -> periodic dispatcher atomically claims due rows
  -> dispatcher enqueues an ID in Bull
  -> idempotent worker applies the transition
  -> stale claims are reaped/reconciled
```

For manual billing and domain-row counting, no new outbox is needed. When verified online
payment must activate a subscription, the payment row and durable pending transition are
written in one transaction; a dispatcher delivers it until the idempotent consumer
succeeds. Extract a reusable outbox table/dispatcher only after another domain needs the
same abstraction.

In-process emission before commit is not sufficient for payment provisioning: it can
publish rolled-back state, and a process crash after commit can lose the event.

## Invoices and the payment boundary

Add invoices when the first approved monetary charge moves into the product, whether its
collection is online or manual. An order/checkout intent, an invoice, and a payment attempt
answer different questions:

```text
Invoice
  agency
  subscription?
  status: draft | open | paid | void | uncollectible
  currencyCode
  periodStart?
  periodEnd?
  subtotalAmountMinor
  discountAmountMinor
  totalAmountMinor
  finalizedAt?
  dueAt?

InvoiceLine
  invoice
  type: recurring | usage | adjustment
  descriptionSnapshot
  meterKey?
  quantity
  unitAmountMinor
  totalAmountMinor
  sourceReference?
```

Finalized invoices and lines are immutable. A correction produces an adjustment or credit
record according to the later refund policy.

This document owns the invoice and the commercial effect of confirmed payment. The payment
attempt shown above is only the integration seam; payment state, settlements, provider
events, manual evidence, refunds, and reconciliation are specified in
[payments-and-money-movement.md](payments-and-money-movement.md). A browser callback is
never proof of payment, and duplicate verified callbacks never advance a subscription
twice.

The review of Jibit, Zibal, bank deposit, card-to-card, mock, order, transaction, and
receipt concepts from `main-billing` is captured in the payment document. Vandar or
another provider is a future adapter only after an operational/contract check; the
architecture does not assume it exists.

## Module boundaries by observed slice

Do not create nine empty services up front. Add a boundary when its owning behavior lands:

| Slice | Minimum owners |
|---|---|
| Lead counter | lead repository/service; period helper only if reused |
| First subscription | plan catalog, subscription lifecycle, entitlement resolver/guard |
| Generic metering | usage meter/event repository and query service |
| First monetary charge | invoice calculator/service |
| Payment collection | payment service, provider port/adapters, durable dispatcher/worker |
| First hard quota | atomic usage service; bucket repository |
| First hard external quota | reservation service and reconciliation |

No service should combine subscription transitions, invoice calculation, provider calls,
usage enforcement, and notifications as the old 800-line lifecycle prototype did.

## Reuse from the old branches

Reuse selectively:

- configurable plans and stable feature-key intent;
- the boolean feature decorator/guard shape, integrated into `AgencyScoped`;
- subscription and usage UI concepts, rebuilt under current localized routes and SWR
  conventions;
- provider port, mock/manual provider, order/transaction/receipt lessons from
  `main-billing`.

Replace rather than port:

- user-owned subscriptions;
- mutable seeded plan rows;
- `features` and `currentUsage` JSON counters;
- floating-point financial calculations;
- price comparison as upgrade/downgrade policy;
- direct provider/order calls inside a subscription transaction;
- non-durable event provisioning and non-idempotent payment-success handling;
- proration and renewal as unnecessary independent sources of truth.

## Implementation order

| Slice | Trigger | New billing/metering tables |
|---|---|---|
| 0. Lead foundation | E3-1/E3-5 | none; `LeadEntity` is the authoritative count source |
| 1. Subscription contract | first real plan/contract | `Plan`, `PlanVersion`, `Subscription`, required entitlements |
| 2. Generic meter | a meter not cleanly answered by domain rows | `UsageMeter`, `UsageEvent` |
| 3. Invoice payable | first approved monetary charge | `Invoice`, `InvoiceLine` |
| 4. Online collection | first online provider | payment records and durable delivery defined in the payment document |
| 5. Hard quota | first observed atomic hard limit | `UsageBucket`, threshold crossings |
| 6. External hard quota | first hard-limited external side effect | `UsageReservation`; reconciliation |

The exact order of slices 1 and 2 may swap if a generic meter is observed before a paid
contract. Neither requires building the later slices.

## Verification requirements

Test the property introduced by each slice, in PostgreSQL where database behavior matters:

- Lead counter: qualification time remains stable across later statuses; period bounds are
  half-open and agency-scoped.
- Subscription: a partial unique index rejects two live subscriptions; a new plan version
  does not change an existing contract.
- Usage events: retrying one idempotency key changes usage once; corrections preserve the
  original event.
- Hard bucket: two concurrent consumes at 9/10 allow exactly one; rollback leaves neither
  domain action nor usage.
- Reservation: success, release, retry, and expired-pending reconciliation preserve
  `consumed + reserved`.
- Thresholds: each configured crossing is recorded/delivered once.
- Payment: duplicate callbacks produce one settlement and one subscription transition;
  a worker crash leaves durable retryable state.
- Periods: exact 30-day boundaries do not drift when a scheduler runs late; an event at
  the exact end belongs to the next period.
- Invoices: finalized line amounts and terms remain unchanged after catalog updates.

An in-memory mock cannot prove concurrency, partial-index, or transaction properties.

## Open product decisions

This architecture deliberately does not decide:

- plan names, features, and prices;
- supported billing currencies and which catalog version/price is offered in each market;
- immediate versus next-boundary plan changes;
- trial eligibility and duration;
- grace duration and which paid features remain available while past due;
- which observed meters are soft or overage, and whether any product limit is hard;
- included qualified-lead quantity and overage price;
- dispute, credit, refund, and rollover policy;
- the first online payment provider.

Resolve these from product evidence or a paid contract. None requires speculative bucket,
reservation, or payment infrastructure before its trigger appears.
