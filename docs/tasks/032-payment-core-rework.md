# Task — Rebuild the boilerplate payment module as a verified payment core

Filename: `032-payment-core-rework.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-8 (`docs/product/mvp.md` §E10)
**Depends on:** nothing
**Lands in:** `boilerplate/main-billing` first (reworked in place), then merged here — see
`AGENTS.md` §Boilerplate and derived projects
**Source:** founder decisions 2026-11-27: rework `main-billing` rather than start a new
module; gateway not yet chosen. The tour checkout rules are in briefs 033 and 034.
`docs/engine/payments-and-money-movement.md` is the architecture of record.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `.claude/skills/upstream-sync/SKILL.md` (§Land upstream first, module branches);
`docs/engine/payments-and-money-movement.md` in full (it is the contract); then, in the
boilerplate worktree, `apps/core-api/src/billing/` on `main-billing` to know what to delete
and which adapter knowledge to keep in history.
**Do not read:** this project's product, tour, partner or storefront code;
`main-subscription` or `main-wallet` beyond confirming they import `OrderEntity` and
`TransactionEntity`; `docs/archive/`.

**Files and precedents.**

```text
boilerplate/main-billing apps/core-api/src/billing/      prototype: order/, payment/, transaction/ (5.8k lines) — replace
  payment/providers/mock-gateway.service.ts              mock behavior to re-implement with persisted state
  payment/providers/zibal-gateway.service.ts, jibit-gateway.service.ts
                                                         provider knowledge for brief 035 — remove from wiring, keep in history
apps/core-api/src/libs/orm/                              entity base + repository base (extend, never reimplement)
apps/core-api/src/notification/services/notification-dispatcher.service.ts
                                                         PostgreSQL dispatcher + Bull worker pattern for durable delivery
apps/core-api/src/libs/error/error.pipe.validation.ts    validationPipes / formPipes
```

**Task-specific invariants.**

- **Payable, not invoice.** The domain-agnostic payable is a `Payable` record owned by the
  payment core. Domain records (a later subscription `Invoice`, this project's
  `TourOrder`) each own one `Payable` through their own foreign key.
  - The core stores a registered `purpose` key that selects the domain's settlement
    handler. It never stores a product type, a product id or free-form metadata.
  - This is the one deliberate change to the design doc's decision 1. Record it there.
- **What the client may send.** The client never sends an amount, currency, payer or
  purpose. Initiation accepts only `method` and `idempotencyKey`.
- **Units.** Money is `amountMinor` (safe integer) plus `currencyCode`. `IRT` has exponent
  0. Rial conversion belongs inside adapters only.
- **Provider calls.** No provider HTTP call runs inside a database transaction. Unknown
  outcomes stay `pending_confirmation`.
- **Settlement delivery.** Settlement and the domain effect are separate durable steps. The
  settlement transaction writes a `PaymentEffect` row, and the existing dispatcher pattern
  delivers it to the purpose's handler until it is applied. EventEmitter is not a delivery
  mechanism.
- **Mock gateway.** It exists only outside production. When `NODE_ENV=production` its
  provider and routes are not registered at all.

## 1. Outcome

A project that merges `main-billing` gets a payment core it can trust with real money:

- A domain creates a payable with a server-derived amount.
- The payer starts an idempotent payment attempt and is sent to a gateway.
- Callbacks and returns are verified on the server before a settlement is recorded.
- The domain is told exactly once, durably, that its payable was paid.
- Duplicate callbacks, concurrent successes, timeouts and restarts never pay twice and
  never lose a payment.

Development and tests use a persisted mock gateway. Real gateways plug in through the
provider port (brief 035).

## 2. Evidence and reason

Observed on `boilerplate/main-billing` (2026-06-06, 18 commits behind `boilerplate/main`):

- `order.create.dto.ts` accepts a client `amount` and `productType`.
- `OrderEntity` is user-owned with a `decimal` amount and no currency.
- `TransactionEntity` mixes payments, refunds and fees.
- `payment.controller.ts` (686 lines) handles Jibit and Zibal callbacks inline.
- The PWA pages live under `apps/pwa/src/app/dashboard/` without the `[locale]` segment.

`docs/engine/payments-and-money-movement.md` §Reuse and replacement lists each of these as
replace-not-port. Partner tour sales (E10) is the first real collection flow.

## 3. Decided behavior

1. **Branch hygiene.** On `main-billing`, merge `boilerplate/main` first. Then delete:
   - `order/` and `transaction/`;
   - `payment.controller.ts` and the manual receipt flow;
   - the Jibit, Zibal, card-to-card and bank-deposit providers;
   - the PWA `dashboard/payments` and `dashboard/transaction` pages and their route items.

   Their knowledge stays in Git history for briefs 035 and later manual-payment work.
2. **Records**, following the design doc's core-model fields:
   - `Payable`: `publicId`, `purpose`, `amountMinor`, `currencyCode`, `payer`
     (`UserEntity`), `status` (`open`, `settled`, `canceled` or `expired`), `expiresAt?`,
     `returnPath` (server-set relative path), `description` (≤120), `settledAt?`.
   - `PaymentAttempt`, with uniques `(payable, idempotencyKey)` and
     `(provider, providerAccountKey, providerPaymentReference)`.
   - `PaymentSettlement`, with `unique(paymentAttempt)` and `unique(settlementKey)`.
   - `ProviderEvent`, with `unique(provider, providerAccountKey, providerEventKey)`.
   - `PaymentEffect`: `{payable, settlement, purpose, status, attemptCount, nextAttemptAt}`,
     with `unique(settlement)`.
3. **Domain API** (exported service):
   - `createPayable({purpose, amountMinor, currencyCode, payerUserId, expiresAt?,
     returnPath, description}, em)` joins the caller's transaction.
   - `cancelPayable(publicId)` refuses once settled.
   - `registerPayableHandler(purpose, handler)` takes a handler receiving
     `{payablePublicId, settlementId, amountMinor, currencyCode, settledAt}`. The handler is
     idempotent on `settlementId`.
4. **HTTP API.**
   - `POST /payables/:publicId/payment-attempts {method, idempotencyKey}`: the caller must be
     the payable's `payer`. The payable must be `open` and unexpired.
   - `GET /payment-attempts/:publicId`: payer only; returns canonical status and
     `returnPath`.
   - `POST /payment-provider-events/:provider`: narrow public endpoint. It persists the
     event and acknowledges.
   - `GET /payments/return/:attemptPublicId`: browser return; presentation only. It answers
     302 to the PWA `/[locale]/payments/attempts/:publicId`.
   - `GET /admin/payments/needs-review`: `@Roles(Role.ADMIN)`, read-only.
5. **Workers** (Bull, bounded retries, `nextAttemptAt`):
   - provider event verification;
   - the settlement transaction (lock attempt and payable; check amount, currency and
     reference; insert settlement; mark attempt and payable; write `PaymentEffect`);
   - effect dispatch;
   - a stale-attempt reconciler that inquires where the provider supports it;
   - payable expiry.

   A settlement for an expired, canceled or already-settled payable is recorded and flagged
   `needs_review`. It is never applied twice.
6. **Provider port.** Implement the port exactly as the design doc's §Provider port, with
   DI registration per adapter. Mock adapter:
   - state persisted in a `mock_gateway_purchase` table;
   - a dev-only HTML page `GET /payments/mock-gateway/:attemptPublicId` with Succeed, Fail
     and Abandon buttons that post a provider event;
   - `inquire` supported;
   - optional delays to simulate timeouts.
7. **PWA.** `/[locale]/payments/attempts/[publicId]` polls the attempt. It shows
   "confirming payment", succeeded or failed, and links to `returnPath`. It never trusts
   query parameters.
8. **Merge here.** Merge `main-billing` into this project on a branch off `main`, following
   upstream-sync. No project domain registers a purpose yet; brief 034 does.

## 4. Scope

**In:** the `main-billing` catch-up merge and deletions; records, services, endpoints,
workers, mock adapter, attempt status page; module documentation; PostgreSQL integration
tests; the merge into this project.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Real gateway adapter | Brief 035, blocked on the gateway decision. |
| Manual payment evidence, refunds, wallet, settlement reports | Later design-doc slices 4–7; no approved workflow yet. |
| Subscription invoices | Not this project's scope. `main-subscription` and `main-wallet` will need a follow-up rework because their `Order`/`Transaction` imports break; record that in the module docs. |
| Tour orders and checkout UI | Briefs 033–034. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

PostgreSQL-backed integration tests (not in-memory) prove each item from the design doc's
§Verification requirements that applies to this slice:

- Initiation DTOs reject `amount`, `currency`, `purpose` and `payer`. A non-payer gets
  403.
- Two identical initiations return one attempt.
- Duplicate provider events produce one event row, one settlement and one effect.
- Verified amount, currency or reference mismatches never settle and are flagged
  `needs_review`.
- Two concurrent success paths settle once.
- A mock "timeout" stays `pending_confirmation` and the reconciler later resolves it.
- Killing the worker after the settlement commit leaves the effect `pending`, and a
  restart applies it exactly once to a test purpose handler.
- A settlement on an expired payable is recorded and flagged, and the handler is not
  called.

Also:

- An end-to-end run in the browser against the mock gateway reaches the attempt page's
  succeeded state, and the test handler ran once.
- With `NODE_ENV=production`, `/payments/mock-gateway/*` answers 404.
- `pnpm --filter core-api lint` and `pnpm --filter pwa lint` pass on both the boilerplate
  branch and the project merge.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/payments-and-money-movement.md`: decision 1 and §Core model (Payable owned by the core; domains own a Payable; `PaymentEffect` generalizes `BillingTransition`), §Reuse and replacement (done), §Implementation order (slice 2 built). Module docs on the boilerplate branch. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
