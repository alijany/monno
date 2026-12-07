# Task — Show partners the commission each attributed order earns on what the traveler paid

**Written:** 2026-12-07 · **Product backlog:** E10-9 (`docs/product/mvp.md` §E10), the
pending and payable states and the attributed-order view only
**Depends on:** nothing (the mock payment provider settles orders locally)
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder decision 2026-12-07, recorded as
[decision 7, Commission base](../discovery/partner-tour-sales.md#decisions-of-record-2026-11-27)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`; `docs/engine/partner-sales.md`
§Partner selection, §Attribution and §Bookings; decision 7 and §Effect on commission and
fees in `docs/discovery/partner-tour-sales.md`. **Do not read:** the storefront, Puck editor
or payment-core internals; `docs/archive/`; brief 035.

**Files and precedents.**

```text
apps/core-api/src/partner-offer/partner-offer.constants.ts   partnerEarnings(): the one floor(amount × bp / 10000) in BigInt; reuse it, do not write a second formula
apps/core-api/src/partner-selection/partner-selection.controller.ts   `partners/me` routes behind PartnerService.requireApproved: precedent for the new partner orders route
apps/core-api/src/tour-order/tour-order.entity.ts            snapshots: amountMinor, commissionBasisPoints, partner, departureDate/returnDate, finalConfirmedAt, refundAmountMinor
apps/core-api/src/tour-order/tour-order.service.ts           listMine (traveler list, paging) and the agency/admin order DTO mappers (~line 1818) that already carry commissionBasisPoints
apps/core-api/src/tour-order/dtos/tour-order.dto.ts          order DTOs that gain the computed commission
apps/pwa/src/app/[locale]/dashboard/partner/page.tsx         ApprovedPartnerTabs: add the "orders" tab here
apps/pwa/src/app/[locale]/dashboard/partner/partner.component.selection.tsx   closest list-in-a-tab precedent (DataView, SWR, partner.api.ts)
apps/pwa/src/app/[locale]/dashboard/partner/partner.component.offers.tsx      catalog earnings range copy (partner.offers.earnings*)
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.component.partner-offer.tsx   agency rate field; its hint is `rateHint`
apps/pwa/src/app/[locale]/dashboard/payouts/page.tsx         admin payout queue; shows the rate today, gains the amount
```

**Task-specific invariants.**

- Commission is derived on read from snapshots the order already holds (`amountMinor`,
  `commissionBasisPoints`, status, dates). Add no stored commission column: a stored
  figure would need a second write on every refund and could drift from the order.
- The base is the tour amount on the order. Today that is exactly `amountMinor` in `IRT`
  (one payment, no Monno or gateway fee on the order, refunds are full). Do not fold
  `listedPrice*` or the offer's current rate into the calculation.
- The partner never sees traveler identity: no name, phone, email or `contactPhone`.
- An order without `partner` is not the partner's; every route resolves the partner from
  the session and filters by it, so another partner's order is invisible, not 403.

## 1. Outcome

An approved partner opens a new "Orders" tab in their dashboard and sees every booking
attributed to them: the tour, the booking date, the departure date, the number of
travelers, where the booking stands and what it earns them. The figure is the order's
commission rate applied to what the traveler actually paid, so tours with several
departures, hotel options or agency quotes are no longer a problem. Agencies are told
plainly what the percentage applies to, and admins see the commission in toman in the
payout queue.

## 2. Evidence and reason

- Only the rate reaches the order: `tour-order.service.ts:393` snapshots
  `commissionBasisPoints` from `resolveForOrder`; no code computes an amount from it.
- The catalog preview `partnerEarningsRange` is per traveler over the tour's listed
  `priceAmount`–`priceToAmount`. An immediate order can be on a departure or option priced
  elsewhere, and a quote's `amountMinor` is whatever the agency confirms, so the listed
  range cannot be the commission.
- The agency's `rateHint` (fa.json, `…rateHint`) says the partner receives the percentage
  "of the price of each traveler", which reads as the listed price.

## 3. Decided behavior

**Commission state and amount** (one pure function in the tour-order module, e.g.
`partnerCommission(order, today)`, returning `null` for an order without a partner):

| Order | State | Amount shown |
|---|---|---|
| `requested` | `awaiting_price` | none |
| `confirmed`, `awaiting_payment` | `unpaid` | expected: `partnerEarnings(amountMinor, bp)` |
| `paid`, tour not yet run (including awaiting the agency's final decision) | `pending` | `partnerEarnings(amountMinor − (refundAmountMinor ?? 0), bp)` |
| `paid`, `finalConfirmedAt` set, tour has run | `payable` | same |
| `canceled`, `expired`, `declined`, `refund_pending`, `refunded` | `none` | 0 |

- **Has run** means the order's `returnDate`, else its `departureDate`, is before today,
  using `startOfToday()` from `src/tour/tour.visibility`, the same boundary that makes a
  departure "today or later" in `tour.departure.service.ts`. An order
  with neither date (the all-filled quote path) stays `pending`.
- Floor once per order on the base, never per traveler and summed.
- A traveler cancellation earns nothing even when a penalty is kept. No penalty path
  exists yet (E10-11); the table above is the rule it must keep.

**API.**

- `GET /partners/me/orders` (approved partners, else 403 `partner.not_approved`, as on the
  selection routes): the partner's attributed orders, newest first, `limit`/`offset` paged
  like `listMine`. Each item: `reference`, tour `{id, title}`, `createdAt`,
  `departureDate`, `travelerCount`, order `status`, `commissionBasisPoints`,
  `commission: {state, amountMinor | null, currencyCode: 'IRT'}`. The response adds
  totals of `pending` and `payable` amounts over all of the partner's orders, not just the
  page.
- The agency order detail and the admin payout queue items gain the same `commission`
  object next to the existing `commissionBasisPoints`.

**PWA.**

- `dashboard/partner` gets a fourth tab, "Orders" (`partner.tabs.orders`), after
  "My selection", rendered with `DataView`. Each row shows the tour title, the booking and
  departure dates, travelers, a status label and the commission: "awaiting the agency's
  price", "expected X" for unpaid, "X (pending until the tour runs)", "X (payable)", or
  "no commission" for `none`. The two totals sit above the list. Empty state explains that
  bookings made through the partner's links and storefront appear here.
- The catalog earnings line (`partner.offers.earnings*`) says the range is an estimate
  per traveler and that the commission is calculated on what the traveler pays.
- The agency `rateHint` says the partner receives this percentage of what the traveler
  pays on monno for the tour, and nothing if the booking is canceled or refunded.
- The admin payout card shows the commission amount next to the rate; the agency booking
  detail shows rate and amount where it shows the partner today (or after the paid amount
  when it shows nothing partner-related yet).
- Format money and dates with next-intl formatters; references render monospaced LTR as
  elsewhere.

## 4. Scope

**In:**

- The derived commission function, its unit spec, the partner orders route and DTO, the
  `commission` object on agency and admin order DTOs.
- The partner "Orders" tab, the catalog and agency hint copy, the payout card amount.
- `fa.json` then `en.json` keys under `partner.orders`, `partner.tabs` and the existing
  offer and payout namespaces.

**Out:**

| Deferred | Why it stays out |
|---|---|
| `paid` and `adjusted` commission states, partner payout recording, partner bank details | Needs a partner payout process the founder has not decided; a later E10-9 brief |
| Agency net proceeds, Monno sales fee, refund reserve | E10-10; the fee rate is not agreed |
| Cancellation penalties and partial refunds | E10-11; the function above already keeps its rule |
| Deposit and balance payments, non-tour charges | Neither exists; decision 7 records the rule for when they do |
| Click or claim statistics, notifications to partners | Not approved |

## 5. Decisions and blockers

None — this brief is decision-complete. The base, exclusions and cancellation rule are
decision 7 in `docs/discovery/partner-tour-sales.md`; "payable after the tour runs" is
§Money flow there.

## 6. Verification bar

- Unit spec for the commission function covers every row of the table, a refunded paid
  order, an order with no dates, a `null` partner, and flooring (e.g. 1,234,567 toman at
  1,250 bp is 154,320, not a per-traveler sum).
- With the mock provider, an approved partner claims a storefront hand-off, books an
  immediate tour as a traveler, pays, and `GET /partners/me/orders` shows `pending` with
  `floor(amountMinor × bp / 10000)`; after the agency final-declines it shows `none` and 0.
- A quote order shows `awaiting_price`, then `unpaid` with the agency's confirmed amount,
  including one outside the catalog's range.
- A second approved partner's `GET /partners/me/orders` does not contain the first
  partner's order; a pending partner gets 403 `partner.not_approved`.
- No partner response contains the traveler's name, phone or email.
- Rendered in Playwright in `fa` at 390px and 1280px: the Orders tab with rows and totals,
  its empty state, the catalog estimate line, the agency rate hint, and the payout card
  amount.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md`: a new §Partner commission (state table, base, route) linked from §Bookings, and the Not yet lines in §Attribution and §Bookings |
| Milestone status, blocker, or next step | `docs/e1-state.md` partner-sales line, if it lists E10 progress |
| Product scope, priority, or gate | `docs/product/mvp.md` E10-9 row: states `pending`/`payable` and the attributed-order view built; `paid`/`adjusted` remain |
