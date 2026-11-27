# Task — Let travelers pay a confirmed booking in Veravoy

Filename: `034-tour-booking-payment.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-8 (`docs/product/mvp.md` §E10)
**Depends on:** 032 (payment core, merged here) and 033 (booking confirmation) landed
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder decisions 2026-11-27. `docs/discovery/partner-tour-sales.md`
§Booking and payment requirements items 1–3.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** the discovery section named in Source; `docs/engine/payments-and-money-movement.md`
§Decisions and §Online collection flow (as amended by 032); `docs/engine/partner-sales.md`
§Bookings.
**Do not read:** payment-core internals beyond its exported service and endpoints, provider
adapters, crawler, Instagram, storefront code, `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/billing/                       payment core from 032: createPayable, cancelPayable, registerPayableHandler
apps/core-api/src/<tour-order module from 033>    TourOrderEntity, transitions, confirm endpoint, expiry job, notifier
apps/pwa/src/app/[locale]/orders/[reference]/     traveler order page from 033 — gains checkout and receipt states
apps/pwa/src/app/[locale]/payments/attempts/[publicId]/   attempt status page from 032
```

**Task-specific invariants.**

- **The payable.** A confirmed order owns exactly one `Payable` with:
  - `purpose: 'tour_order'`;
  - amount and currency equal to the confirmed total;
  - `payer` = the traveler;
  - `expiresAt` = `paymentDeadline`;
  - `returnPath` = `/orders/<reference>`.

  It is created in the same transaction as the confirm transition.
- **What marks an order paid.** Only the registered `tour_order` settlement handler moves
  an order to `paid`. It is idempotent on `settlementId` and never runs from a browser
  return or query value.
- **Disclosures.** Agency name, Veravoy's role, support route, final amount and the
  cancellation policy appear on the checkout itself, before the Pay action. Order
  reference, amount, paid time, agency, Veravoy's role, and the status, change, cancel and
  refund routes appear on the receipt.

## 1. Outcome

When an agency confirms a booking, the traveler opens their order and sees the final toman
amount, deadline, agency, Veravoy's role, the cancellation policy and how to reach support.
They accept the purchase terms and pay through the gateway (the mock gateway until brief
035). Returning from the gateway, they see the payment being confirmed and then the paid
receipt. The agency sees the order as paid. An unpaid order expires at its deadline, and a
traveler who cancels before paying cannot pay afterwards.

## 2. Evidence and reason

After 032 and 033, orders reach `confirmed` but cannot be paid, and the payment core has no
purpose registered. The discovery requirements require checkout disclosures and receipts
on every entry path: direct link, partner storefront, partner domain.

## 3. Decided behavior

1. **Confirm.** Confirm (033) additionally calls `createPayable` in its transaction and
   stores `order.payable`.
2. **Cancel and expiry.**
   - Traveler cancel and order expiry call `cancelPayable` or rely on payable expiry.
   - Cancel is refused with `tour_order.already_paid` once the payable is settled.
   - The 033 expiry job skips orders whose payable is settled.
3. **Settlement handler.** `registerPayableHandler('tour_order', handler)`:
   - moves the order `confirmed → paid`;
   - records `paidAt` and `settlementId`;
   - appends a transition;
   - after commit, sends the agency an in-app `tour_order_paid` notification and the
     traveler an SMS `tour_order_paid` with reference and amount.

   A settlement for an order that is `canceled` or `expired` is left to the core's
   `needs_review` flag. The handler does not resurrect the order.
4. **Checkout state** on `/[locale]/orders/[reference]` while `confirmed` and unexpired:
   - the disclosure block;
   - a purchase-terms acceptance checkbox linking to the site terms;
   - a Pay button that calls `POST /payables/:publicId/payment-attempts` with a fresh
     idempotency key per click session and follows the returned redirect;
   - the deadline countdown in the traveler's time zone through next-intl.
5. **Receipt state** while `paid`: everything listed in the invariants, plus "request a
   change, cancellation or refund" routes that point to the support contact. The refund
   workflow is E10-11.
6. **Agency booking detail.** It shows payment status (awaiting, paid with time, expired)
   and the paid amount. Staff cannot change the amount after confirm.
7. **Order API.** The traveler order API gains `payablePublicId`, `payableStatus` and
   `paidAt`.

## 4. Scope

**In:** the confirm, cancel and expiry wiring; the settlement handler; checkout and receipt
states; agency payment status; two notification events; messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Real gateway | Brief 035. Until then only the mock gateway exists, and it is absent in production. |
| Refunds, cancellation penalties after payment | E10-11. |
| Partner commission states, agency payouts | E10-9, E10-10. |
| Deposits and balance payments | §Money flow allows them; not part of the first path. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- **Happy path** (end to end in the browser, with the mock gateway):
  1. Agency confirms 12,000,000 IRT.
  2. The traveler sees the checkout disclosures before Pay.
  3. Pay → mock Succeed → attempt page "confirming", then succeeded → order page shows
     the receipt.
  4. The agency detail shows paid.
- **Settlement and failures:**
  - A duplicate mock success event produces one settlement and one `paid` transition.
  - A mock Fail leaves the order `confirmed`, and paying again works.
- **Cancel and expiry:**
  - Cancel before paying, then attempt initiation, gets refused.
  - Paying after the deadline is refused by the core because the payable has expired.
- **Tampering:**
  - A request body carrying `amount` is rejected.
  - Another user paying the order gets 403.
- **Rendering:** checkout and receipt render in `fa` and `en` at 375px and 1280px, with
  amounts formatted by next-intl.
- **Notifications:** the paid SMS and agency in-app notification fire once per settlement.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Bookings (payment states). `docs/engine/notifications.md` §What is notified (`tour_order_paid`). `docs/engine/payments-and-money-movement.md` §Implementation order (first purpose registered). |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
