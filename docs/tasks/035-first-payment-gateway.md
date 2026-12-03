# Task — Connect the first real payment gateway

Filename: `035-first-payment-gateway.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-8 (`docs/product/mvp.md` §E10)
**Depends on:** 032 (payment core and provider port) landed
**Lands in:** `boilerplate/main-billing` first, then merged here — see `AGENTS.md`
§Boilerplate and derived projects
**Source:** founder decision 2026-11-27: the gateway is not chosen yet; build against the
mock until it is. `docs/engine/payments-and-money-movement.md` §Provider port and §Open
product and operational decisions.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `docs/engine/payments-and-money-movement.md` §Provider port, §Provider event
inbox, §Reconciliation and recovery; the chosen gateway's current official API
documentation; the prototype adapter for that gateway from `main-billing` history.
**Do not read:** project domain code (tour orders, partners), `docs/archive/`.

**Files and precedents.**

```text
git show 02dfe4f:apps/core-api/src/billing/payment/providers/zibal-gateway.service.ts
git show 02dfe4f:apps/core-api/src/billing/payment/providers/jibit-gateway.service.ts
git show 02dfe4f:apps/core-api/src/billing/payment/dtos/zibal.dto.ts, jibit.dto.ts
        prototype request/verify mapping and IRT→IRR ×10 conversion — knowledge only; check against current docs
apps/core-api/src/payment/ (after 032)   provider port, DI registration, mock adapter as the shape to match
```

**Task-specific invariants.**

- **Adapter boundary.** The adapter owns authentication, exact provider units
  (IRT→IRR ×10 where the gateway uses Rials), request and response mapping, timeouts and
  redaction. No domain or core code branches on the gateway's result codes.
- **Client reference.** It is the local attempt's stable `publicId`, so the reconciler can
  inquire after a crash between provider call and local commit.
- **Stored data.** Only sanitized fields are stored. No full card number, merchant secret
  or raw response.
- **Configuration.** Merchant credentials come from environment variables documented in
  `.env.example`, and are never logged.

## 1. Outcome

Monno can collect real toman payments through its chosen gateway. Travelers are sent to
the gateway, return to the attempt page, and their payment is verified on the server and
settled through the same core path the mock uses. Stuck attempts are resolved by inquiring
with the gateway.

## 2. Evidence and reason

After 032, only the mock adapter exists, so no real money can be collected. `main-billing`'s
prototype has Zibal and Jibit adapters that encode request, verify and Rial-conversion
knowledge. They must be re-checked against current provider contracts before reuse.

## 3. Decided behavior

1. Implement one adapter for the chosen gateway against the 032 provider port: `initiate`,
   `verify`, and `inquire` where the gateway supports it. Implement
   `verifyEventSignature` if the gateway signs callbacks.
2. Map the gateway's callback or return to `POST /payment-provider-events/:provider` as
   `ProviderEvent` rows, using a provider event id or a deterministic key from stable
   references.
3. Test the adapter's unit conversions and result mapping with recorded sanitized fixtures.
4. Verify against the gateway's sandbox or test merchant before production. Record the
   evidence in the module docs.

## 4. Scope

**In:** one adapter, its configuration, fixtures and tests, module docs, and the merge here.

**Out:**

| Deferred | Why it stays out |
|---|---|
| A second gateway, card-to-card or bank deposit | Add on observed need. |
| Refund through the gateway | E10-11 and payment-design slice 5. |
| Settlement-report reconciliation | Only if the gateway offers reports and volume justifies it. |

## 5. Decisions and blockers

1. **Which gateway, under which merchant account?** Recommendation: whichever gateway
   Monno's merchant account is approved with first. Zibal and Jibit both have prototype
   knowledge to reuse. The merchant account must be registered to the domain that receives
   callbacks (currently `monno.ir`). Record the gateway, the merchant account holder and the
   callback domain here before changing the status to `ready`.

## 6. Verification bar

- Adapter unit tests cover:
  - IRT→provider-unit conversion for 1 and 999,999,999 toman;
  - every documented result code mapped to succeeded, failed or pending;
  - redaction of card data.
- The core's PostgreSQL tests from 032 pass with this adapter in place of the mock for
  duplicate-event and mismatch cases, using fixtures.
- A sandbox payment completes end to end on a staging deployment. That run is operational
  evidence, recorded in the module docs; no production charge is made by the agent.
- No credential appears in logs or the database.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/payments-and-money-movement.md` §Open product and operational decisions (first provider answered); module docs on the boilerplate branch. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | `docs/product/mvp.md` §8 open question on the gateway: mark it answered. |
