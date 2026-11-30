# Task — Record manual agency payouts for confirmed, paid bookings

Filename: `039-manual-agency-payout.md`.

**Written:** 2026-11-30 · **Product backlog:** E10-10 (`docs/product/mvp.md` §E10), v1 manual slice
**Depends on:** 034 (payment, final confirmation, `TourOrderAdminController`, `/dashboard/refunds`) landed
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** 2026-11-30 founder decision: agency payouts are handled manually through the
dashboard after payment is verified and the agency confirms the booking.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `docs/discovery/partner-tour-sales.md` §Money flow → Agency and partner payouts;
`docs/engine/partner-sales.md` §Bookings (as updated by 034).
**Do not read:** the payment core beyond what 034 uses, provider adapters, partner
commission code, storefront, `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/tour-order/tour-order.admin.controller.ts   034's refund queue — the payout queue sits beside it
apps/core-api/src/tour-order/tour-order.service.ts            034's refund recording — same lock, idempotency and transition pattern
apps/pwa/src/app/[locale]/dashboard/refunds/                  034's admin queue + modal — copy for /dashboard/payouts
apps/pwa/src/app/[locale]/dashboard/bookings/[reference]/     agency booking detail — gains payout status
apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx  admin nav entry
```

**Task-specific invariants.**

- **Eligible** means `status = paid` and `finalConfirmedAt` set, and no payout recorded.
  Both the verified payment and the agency's final confirmation are required
  (§Money flow item 1). `refund_pending` and `refunded` orders are never eligible.
- **One payout per order in v1.** The admin types the amount actually transferred:
  a positive whole-toman integer no larger than the order's `amountMinor`. Veravoy's fee is
  not agreed yet, so nothing computes net proceeds.
- No agency bank details are stored; the admin uses the destination agreed off-platform.

## 1. Outcome

An admin opens "Payouts" in the dashboard and sees every paid booking the agency has
confirmed and nobody has paid out yet, with the paid amount and the partner commission
snapshot for reference. After transferring the agency's share by bank, the admin records the
amount and the transfer reference. The booking moves to "Paid out", and the agency sees the
payout amount, date and reference on its booking.

## 2. Evidence and reason

034 records payment and the agency's final confirmation but nothing pays the agency. The
founder chose manual payouts for v1 instead of the computed net-proceeds model in §Money
flow item 2, which needs the agreed Veravoy fee and refund reserve.

## 3. Decided behavior

1. **Order fields.** `payoutAmountMinor`, `payoutTransferReference`, `paidOutAt`,
   `paidOutBy`; a `paid_out` transition kind. Status stays `paid`.
2. **Admin API** on `TourOrderAdminController`:
   - `GET tour-orders/admin/payouts?status=due|paid_out` — reference, tour, agency, paid
     amount, `paidAt`, `finalConfirmedAt`, `commissionBasisPoints` and the partner's name when
     attributed; for `paid_out` also the payout fields and admin. `due` is oldest
     `finalConfirmedAt` first.
   - `POST tour-orders/admin/:reference/payout {amountMinor, transferReference}`
     (`formPipes`; reference 1–64 chars). Under the order lock, from an eligible order only,
     otherwise `tour_order.not_payable_out` (409). A repeat with the same amount and reference
     answers with the order; different values are `tour_order.already_paid_out` (409). After
     commit the agency members get in-app `tour_order_paid_out` with reference and amount.
3. **Admin page** `/dashboard/payouts`, admin nav under "administration" beside Refunds:
   tabs Due / Paid out, a modal with amount (Persian digits accepted) and transfer reference.
4. **Agency booking detail** shows "Payout due" on an eligible order and "Paid out" with
   amount, date and transfer reference once recorded. The agency list and detail responses
   gain the payout fields.

## 4. Scope

**In:** the four order fields and migration, the two admin routes, the admin page, the agency
payout status, the `tour_order_paid_out` in-app event, messages in `fa` then `en`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Computed net proceeds, Veravoy fee, refund reserve, payout schedule | E10-10 full model; needs agreed agency terms. |
| Several payouts per order or one transfer covering several orders | Single full-payment orders only in v1. |
| Partner commission payouts | E10-9. |
| Recovery after an agency cancels a paid-out booking | E10-11 and §Money flow item 3. |
| Storing agency bank details | Destination is agreed off-platform. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- A quote-path order paid through the mock appears under Due; recording 10,000,000 against a
  12,000,000 order moves it to Paid out, and the agency detail shows the amount, date and
  reference.
- An immediate-path order is absent from Due until the agency finalizes it; a declined or
  timed-out one never appears.
- Amount 0, a negative, a fraction or more than the paid amount is a 400 with a field error.
- The same payout posted twice records once and notifies once; different values are 409.
- A non-admin calling `tour-orders/admin/payouts` gets 403.
- The payouts page and the agency payout status render in `fa` and `en` at 375px and 1280px.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Bookings (manual payout). `docs/engine/notifications.md` §What is notified (`tour_order_paid_out`). |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | `docs/product/mvp.md` §E10 E10-10 only if its row tracks build state. |
