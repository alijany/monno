# Task — Manage tour capacity, reserve seats and confirm bookings

Filename: `033-tour-booking-confirmation.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-7 (`docs/product/mvp.md` §E10)
**Depends on:** 029 (`resolveForOrder`) and 025 (partner offers) landed
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Revised:** 2026-11-29. Founder-approved immediate payment and agency quote paths. Travelers sign in by OTP.
`docs/discovery/partner-tour-sales.md` §Booking and payment requirements items 1–3 and 5,
and §Money flow (price and collection).

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** the discovery sections named in Source; `docs/engine/e7-public-site.md`
§Traveler requests (the closest flow); `docs/engine/notifications.md` §What is notified and
§Channels; `docs/engine/partner-sales.md` §Agency offers and §Attribution.
**Do not read:** payment core internals (brief 034 wires payment), crawler, Instagram,
storefront code, `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/lead/traveler-request.*        public intake, requestKey idempotency, agency status tabs, transitions, notifier
apps/pwa/src/app/[locale]/dashboard/leads/       agency Requests tab — list/detail/accept/reject UI precedent
apps/pwa/src/app/[locale]/tours/tours.component.request-form.tsx   tour-page form precedent (stays for non-bookable tours)
apps/core-api/src/partner/                       PartnerOfferEntity (025), PartnerAttributionService.resolveForOrder (029)
apps/core-api/src/agency/agency.permissions.ts   new capability
apps/core-api/src/notification/notification.constants.ts           typed notification events
apps/pwa/src/config/brand.config.ts              brand.contact support phone/email — the support route
apps/pwa/src/app/[locale]/login/                 OTP login — add a safe return path
```

**Task-specific invariants.**

- **Bookable tours.** A tour is bookable on Veravoy only while it has an `open` partner
  offer and passes `publicVisibilityWhere()`. Other tours keep only the information-request
  form and agency contact (invariant 7).
- **Prices.** The traveler never states a price. The agency states the final toman total
  when quoting a request. Immediate checkout uses the final price for the selected party and variant from the server. Both paths snapshot `amountMinor` + `IRT` before payment.
- **Attribution.** It is resolved once, when the order is created: call
  `resolveForOrder` with the request's `vv_partner_attr` cookie. The partner, attribution
  and commission basis points are snapshotted onto the order and never recomputed. Together
  with the ordered tour, order creation time and linked attribution history from 029, these
  retain the evidence for which referral and offer rate produced the commission.
- **Cancellation policy.** Every order snapshots the policy id from its offer
  (`standard_package_v1`).
- **Login return.** The return path after login is a validated same-site relative path.
  Never redirect to an absolute or protocol-relative URL.

## 1. Outcome

With a final price and sufficient entered capacity, a signed-in traveler reserves seats for checkout and the agency makes its final decision after payment (034). On the quote path, the traveler asks to book a hotel option for a
number of travelers. The agency sees the booking request and either confirms it, with the
final toman total and a payment deadline, or declines it with a reason. The traveler is
told by SMS and follows the order on their orders page, which shows the agency, Veravoy's
role and how to reach support. Travelers can cancel before paying. A confirmed order that
passes its deadline expires. Brief 034 adds payment.

## 2. Evidence and reason

Observed:

- Tours have hotel-option variants with prices, but capacity is only a status
  (`available`, `filled`, `unknown`) with no seat count.
- The agency needs a numeric capacity it can update as availability changes. Orders that need a price or availability check still use an agency quote.
- The traveler-request flow already proves intake, idempotency, agency tabs and
  notifications.

## 3. Decided behavior

**Capacity and order path.** Add a single inline “Capacity” field on the agency's tour list
for each departure. An authorized agency member can set, revise or clear the count. Show
remaining availability beside it. Changes affect future availability and preserve existing
holds and bookings. Calculate remaining seats from the entered count less active holds and
booked seats, floored at zero. A numeric zero means sold out. Unknown capacity, or a price
or hotel option requiring verification, uses the quote path.

For immediate checkout, atomically check availability and hold the requested seats through
the checkout deadline. Replays reuse the order and its hold. An unpaid cancellation or
expiry releases the hold once. For a quote, the agency confirms seats and price before
payment and reserves any counted seats through the quote deadline. Both paths share the
same departure inventory. Persist the selected path on the order.

1. **Entity.** `TourOrderEntity` has:
   - `reference`: a unique human code `VV-` plus 6 unambiguous characters;
   - `traveler` (`UserEntity`), `tour`, `variant?`, `agency`, `offer`;
   - `travelerCount` (1–9), `travelerNote?` (≤1000), `contactPhone` (from the account);
   - `status`: `requested`, `confirmed`, `declined`, `canceled`, `expired` or `paid`
     on the quote path. Immediate orders begin `awaiting_payment` with a seat hold. Brief 034 handles verified payment, final agency decisions and refunds;
   - `amountMinor?`, `currencyCode?`, `paymentDeadline?`;
   - `declineReason?` (`no_seats`, `price_changed` or `other`) and `declineNote?`;
   - `cancellationPolicy`;
   - the attribution snapshot: `partner?`, `partnerAttributionId?`,
     `commissionBasisPoints?`;
   - `requestKey`, plus timestamps per transition.

   `TourOrderTransitionEntity` is append-only, following the traveler-request transition
   precedent.
2. **Traveler API** (JWT, any signed-in user):
   - `POST /tour-orders {tourId, variantId?, travelerCount, travelerNote?, requestKey,
     acceptPolicy: true}`. It refuses a non-bookable tour with `tour_order.not_bookable`,
     and `requestKey` replays follow the traveler-request precedent.
   - `GET /tour-orders/me` and `GET /tour-orders/me/:reference`.
   - `POST /tour-orders/me/:reference/cancel` is allowed for unpaid `requested`, `awaiting_payment` or quoted `confirmed` orders.
3. **Agency API.**
   - Reading needs `AGENCY_READ`. `confirm` and `decline` need a new
     `AgencyPermission.BOOKING_WRITE`, granted to owner and member, and are refused while
     suspended.
   - `GET /tour-orders/agency` lists with status tabs and counts.
   - `GET /tour-orders/agency/:reference` returns detail.
   - `POST .../confirm {amountMinor, paymentDeadlineHours}`:
     - `amountMinor` is prefilled in the UI from variant price × traveler count when the
       price basis is per person;
     - `paymentDeadlineHours` is 2–72, default 24;
     - it moves the order to `confirmed`.
   - `POST .../decline {reason, note?}` moves the order to `declined`.
4. **Expiry job.** Expire unpaid checkout holds and unpaid confirmed quotes at their respective deadlines. Brief 034 handles paid orders awaiting an agency response.
5. **Notifications.**
   - In-app `tour_order_requested` to accepted agency members, following the
     traveler-request notifier precedent.
   - SMS to the traveler: `tour_order_confirmed` (amount, deadline, order link) and
     `tour_order_declined`, through the existing notification service.
6. **Tour pages.**
   - A bookable tour shows a primary "Book on Veravoy" action above the existing request
     form and contact links.
   - Public list cards show a "Bookable on Veravoy" badge. This is requirement 5's
     bookable marking. The public tour API gains `bookable: boolean`.
7. **Booking form.** It sits at `/[locale]/tours/[id]/book` and requires sign-in. After
   OTP login it returns to the form. It shows, before submit:
   - the agency name;
   - Veravoy's role ("the agency runs the tour; Veravoy handles booking, payment and
     support");
   - the standard cancellation policy;
   - the support route (`brand.contact`).
8. **Traveler orders.** `/[locale]/orders` and `/[locale]/orders/[reference]` show status,
   amount and deadline when confirmed, agency, Veravoy's role, policy, support route and
   cancel.
9. **Agency bookings.** `/dashboard/bookings` holds list and detail with confirm and
   decline, following the leads Requests tab.

## 4. Scope

**In:** order entities, APIs and DTOs, permission, expiry job, notifications, `bookable`
flag, booking form, traveler orders pages, agency bookings pages, login return path,
messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Payment and receipts | Brief 034. |
| Charging an order with a seat hold | Brief 034 uses the capacity and order path from this brief. |
| Partner view of attributed orders, commission states | E10-9, not briefed. |
| Cancellation penalties and refunds after payment | E10-11, not briefed. |
| Traveler purchase terms (legal text) | Founder-owned; a prerequisite before real paid bookings. |
| Several departures or passengers' identity details | Not requested; `travelerCount` only. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- **Booking request:**
  - A signed-out visitor pressing "Book on Veravoy" signs in by OTP and lands back on the
    form.
  - A quote request creates one `requested` order. An immediately payable order starts with a seat hold. A replay returns the same order.
  - A non-bookable tour gets `tour_order.not_bookable`.
- **Attribution:**
  - With a valid `vv_partner_attr` cookie from 029, the order stores partner, attribution
    and commission basis points.
  - Without the cookie these stay null.
  - Changing the offer rate afterwards does not change the order.
  - The order's attribution points to the winning claim and its prior claim chain, and the
    ordered tour, creation time and stored rate explain the commission decision.
- **Capacity:** edit the count from the tour list. With 4 seats, two simultaneous requests for 3 seats can obtain at most one hold. Lowering capacity preserves that hold. Expiry releases it once. Check zero, unset, and a quote competing for the same seats.
- **Agency actions:**
  - Members can confirm and decline. A suspended agency cannot.
  - Another agency's order gets 404.
  - Confirm with 1 hour or 73 hours is refused.
- **Expiry:** after the deadline, the job moves the order to `expired`.
- **Cancellation:** cancellation before payment releases held seats. Paid cancellations follow 034 and E10-11.
- **Notifications:** the agency in-app notification appears. The traveler SMS is
  dispatched (dev SMS channel or log).
- **Rendering:**
  - Tour page, booking form, traveler orders pages and agency bookings render in `fa` and
    `en` at 375px and 1280px.
  - The disclosures and support route are visible before submit.
- **Regression:** a tour without an open offer has no booking action and an unchanged
  request form.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Bookings (lifecycle, snapshots, bookable rule). `docs/engine/notifications.md` §What is notified (three events). |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
