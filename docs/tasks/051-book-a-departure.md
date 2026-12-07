# Task — Let travelers choose a departure when booking

**Written:** 2026-12-05 · **Product backlog:** E10-7, E10-12 (`docs/product/mvp.md`)
**Depends on:** nothing — departures exist (`tour-variants-and-pricing.md` §11)
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder requirements 2026-12-05 (multiple departure dates: travelers select
their date; preserve departure-specific pricing and availability).

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`,
`docs/engine/partner-sales.md` §Bookings, `docs/engine/tour-variants-and-pricing.md`
§11 Departures.
**Do not read:** the extraction DSL and sink (settled), payment-provider code.

**Files and precedents.**

```text
apps/core-api/src/tour-order/tour-order.service.ts       variant selection + validation (`variantId` required/invalid) = precedent for `departureId`; seats, holds, path, finalUnitPrice
apps/core-api/src/tour-order/tour-order.entity.ts         order gains `departure`
apps/core-api/src/tour-order/dtos/tour-order.dto.ts       create/preview DTOs and projections (`departureDate` currently from order.tour)
apps/core-api/src/tour/tour.me.controller.ts              PUT :id/seats = per-tour seats door to extend per departure
apps/pwa/src/app/[locale]/tours/tours.component.book-form.tsx       hotel-option radio group = precedent for the departure picker
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.component.seats.tsx   seat capacity editor
apps/pwa/src/app/[locale]/dashboard/bookings/[reference]/page.tsx    agency booking detail
apps/pwa/src/app/[locale]/orders/                                     traveler order page
```

**Task-specific invariants.**

- Seat checks and holds stay under the tour row's write lock (`partner-sales.md`
  **Capacity**). Only the counting scope moves to the departure.
- A tour without departure rows (manual tours) books exactly as today, with no
  `departureId` and the tour-level seat count.
- The order snapshots the chosen date. A later re-crawl that removes or moves the departure
  never changes an existing order.

## 1. Outcome

On a tour with several dates, the traveler picks the date they want along with the hotel
and the number of travelers. They pay, or get the agency's quote, for that date only. The
agency sees which date was booked and keeps a separate seat count per date.

## 2. Evidence and reason

- After 050 a tour carries several departures, but `TourOrderEntity` has no departure.
- The order projection reads `departureDate` from `order.tour`, which is only the tour's
  next date.
- `TourEntity.seatCapacity` is documented as "one seat count per departure"
  (`partner-sales.md`). With several departures per tour, that count has to move to the
  departure.

## 3. Decided behavior

**Choosing.**
- Create and preview take `departureId`.
- It is required when the tour has at least one bookable departure: active, today or later,
  and not `filled`. Reuse the `variantId` pattern:
  - a missing id is refused as `tour_order.departure_required`;
  - an id that is not one of the tour's bookable departures is refused as
    `tour_order.departure_invalid`.
  - Add both to the `errors` catalog, fa then en.
- A tour without departure rows takes no `departureId`; sending one is `departure_invalid`.

**Price.**
- The unit price comes from the chosen hotel option when the tour has options. Otherwise it
  comes from the departure's own stated price, else the tour's price.
- With options, a departure price is display-only (050 keeps hotel prices shared across
  dates).
- Conversion, the effective basis and the instant-checkout rule are the current ones
  (`partner-sales.md` §Bookings **Path**; `tour-variants-and-pricing.md` §10).

**Seats.**
- `TourDepartureEntity.seatCapacity` (nullable, agency-set) and remaining seats are counted
  over orders holding that departure.
- `PUT tours/me/:id/seats` accepts an optional `departureId`. Without one it keeps editing
  the tour-level count used by tours without departures.
- The my-tours seats editor lists one row per upcoming departure when the tour has them.

**Snapshot and display.**
- The order stores `departure` (nullable FK) plus `departureDate`/`returnDate` copied at
  creation.
- Projections read the snapshot.
- The order idempotency fingerprint includes `departureId`.
- The traveler order page and the agency booking detail and list show the booked date.

**Book form.**
- A «تاریخ حرکت» radio group above the hotel options. A tour with one bookable date
  preselects it.
- The preview refreshes on change, like a hotel change. Filled or past dates are not
  offered.

## 4. Scope

**In:**

- Migration (order `departure`, snapshot dates, departure `seatCapacity`).
- Create/preview validation, seat accounting per departure, and the path/price source per
  §3.
- Projections, the book form, the seats editor, and the booking/order displays.
- `tour-order` specs.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Per-date hotel price matrix | 050 decision; option prices stay shared across dates |
| Moving a booking to another departure | New agency/traveler flow; not requested |
| Partner storefront date picker beyond the shared book form | Storefront booking links into the same book form |

## 5. Decisions and blockers

None — this brief is decision-complete. Decided 2026-12-05: price source precedence is
option, then departure, then tour. Departure prices with options are display-only until a
date × hotel matrix exists.

## 6. Verification bar

- **Preview with a date:** on the crawled namigasht Bali tour with departures,
  `GET tour-orders/preview` without `departureId` returns
  `tour_order.departure_required`. With the 1405-10-12 departure, 2 travelers and a hotel,
  it returns a toman amount, and `path` follows the §Bookings **Path** rule.
- **Snapshot survives a re-crawl:** the created order shows «۱۲ دی ۱۴۰۵» on
  `/orders/<ref>` and `/dashboard/bookings/<ref>`. Removing that departure by a re-crawl
  does not change the order's date.
- **Seats per date:** capacity 2 on 1405-10-12 and 0 on 1405-10-19. A 2-traveler booking on
  10-19 is refused as `tour_order.sold_out`; on 10-12 it holds 2, and remaining becomes 0
  for 10-12 only.
- **Departure price:** a tour without options whose departure states its own price charges
  that price, not the tour's.
- **Regression:** a manual tour without departures books exactly as before.
- **Rendered:** the book form date picker in fa and en at desktop and 390px, with a mixed
  price.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Bookings (**Capacity**, **Path**, order snapshot); `docs/engine/tour-variants-and-pricing.md` departures section |
| Milestone status, blocker, or next step | `docs/e1-state.md` if it tracks E10-12 |
| Product scope, priority, or gate | none |
