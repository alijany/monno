# Task — Crawl every departure date into one tour

**Written:** 2026-12-05 · **Product backlog:** E10-12 (departure capacity) and the M2.5 tour
model (`docs/product/mvp.md`)
**Depends on:** nothing
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder requirements 2026-12-05 (multiple departure dates), after a local
namigasht crawl kept only the first of five listed dates.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`,
`docs/engine/tour-variants-and-pricing.md` (variants, fingerprint, §9),
`docs/engine/e1-extraction-engine.md` §3 The Recipe DSL,
`docs/e1-state.md` (visibility rule).
**Do not read:** tour-order/booking code (051), payment code, `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/extraction/recipe/recipe.schema.ts      variantsGroupSchema = the precedent for a `departures` group
apps/core-api/src/extraction/executor/recipe-executor.ts  where `variants` are emitted per item
apps/core-api/src/tour/tour-variant.entity.ts             precedent child entity of a tour
apps/core-api/src/tour/tour.sink.ts                       variant upsert/retire (planVariants-style merge, traversal-incomplete guard)
apps/core-api/src/tour/tour.visibility.ts                 publicVisibilityWhere / tourListingBlocker
apps/core-api/src/tour/tour.public.service.ts             departureFrom/departureTo filters, sort, projection
apps/core-api/src/exchange-rate/exchange-rate.service.ts  @Cron precedent for a small periodic pass
apps/core-api/src/extraction/recipes/namigasht.recipe.json   checked-in recipe to update
apps/pwa/src/app/[locale]/tours/tours.component.detail.tsx  hotel-options list = precedent for a departures list
apps/pwa/src/app/[locale]/tours/tours.component.card.tsx    date line on the listing card
```

**Task-specific invariants.**

- One source tour is one `TourEntity`: identity stays `(agency, channel, externalId)`.
  Dates never create tours.
- `TourEntity.departureDate`/`returnDate` stay, as the tour's *next* departure: the earliest
  active departure today or later, else the latest one. They are derived and never
  extracted directly for a tour that has departure rows.
- Manual tours have no departure rows and keep their own `departureDate`. Every rule below
  falls back to it.

## 1. Outcome

A tour that its website offers on several dates shows up once, with all its dates. A
traveler sees the dates on the tour page, and the tour stays listed until its last date
passes. A date the source marks full, or prices separately, shows that.

## 2. Evidence and reason

- Observed 2026-12-05: `namigasht.com/tour/bali-singapore` lists five departures as
  `.date-card[data-date]`: 1405-09-14, 09-21, 10-12, 10-19 and 10-26.
- Each card holds the departure and the return day, e.g. «14 آذر» and «22 آذر», with no
  year on the return.
- The active recipe (`detail.fields.departureDate`, `many: false`) stores only the first,
  which was today, so the tour would drop out of the listing tomorrow.
- Each card loads its own hotel list through `?date=…&type=package`. For three dates the
  responses were byte-identical, so date-specific hotel prices are unproven for this source.

## 3. Decided behavior

**Model.** `TourDepartureEntity`, extending the ORM base, child of the tour with
unique `(tour, departureDate)`. Fields:
- `departureDate` (required), `returnDate?`, `departureDateRaw?`, `returnDateRaw?`;
- `priceAmount?`, `priceCurrency?`, `priceAddOnAmount?`, `priceAddOnCurrency?`, filled only
  when the source states a price on the departure itself;
- `capacityStatus` (`available | filled | unknown`, default `unknown`);
- `sourceStatus` (`active | removed`) and `sortOrder`.

**DSL.**
- An optional `departures` group on a page type, the same shape and scope rules as
  `variants`.
- Recognized fields: `departureDate`, `returnDate`, `departureDateRaw`, `returnDateRaw`,
  `priceAmount`, `priceCurrency`, `priceAddOnAmount`, `priceAddOnCurrency`,
  `capacityStatus`, with the existing transforms (`parseDate:jalali`, `parsePrice`,
  `detectCurrency`).
- A group node without a parseable `departureDate` is dropped.

**Sink.**
- Upsert departures by date.
- On a complete page, mark rows missing from the page `removed`. Keep the variants'
  traversal-incomplete guard: an incomplete run removes nothing.
- Then re-derive the tour's next `departureDate`/`returnDate` and its fingerprint, which
  still hashes the next departure.
- A recipe without a `departures` group behaves exactly as today.

**Listing rules.**
- A tour is publicly visible (and has no `departed` blocker) when either:
  - it has an active departure today or later; or
  - it has no departure rows and its own `departureDate` is null or today or later.
- `departureFrom`/`departureTo` match a tour when any active departure falls in the range,
  or, for a tour without rows, its own date does.
- Sorting uses the derived next date. A daily `@Cron` pass re-derives it for tours whose
  stored next date has passed but who still have a later active departure.

**Display.**
- The public tour API carries `departures: [{id, departureDate, returnDate, raw texts,
  price parts, capacityStatus}]`, active only, ascending, past ones excluded.
- The tour page gets a «تاریخ‌های حرکت» list below the facts, following the hotel-options
  list. Each row shows the date span, its own price when stated (mixed prices via the
  existing price formatter), and the filled marker.
- The listing card shows the next date and «+N تاریخ دیگر» when there are more.
- The my-tours card and the admin tours list show the next date and the departure count.

**Namigasht recipe.**
- New version with a `departures` group scoped `.date-card[data-date]`:
  - `departureDate` from `data-date` via `parseDate:jalali`;
  - `returnDateRaw` from the second day span.
- The tour-level `departureDate` rule is removed.
- Update `namigasht.recipe.json` and publish the version through
  `POST extraction/recipes` plus activate, as done for v2/v3.

## 4. Scope

**In:**

- Entity and migration, DSL schema/types/executor, sink merge, visibility and filters,
  the daily pass, public/my-tours/admin projections, and the PWA display.
- The namigasht recipe.
- Specs for the schema, sink merge and visibility.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Choosing a departure when booking; per-departure seats and holds | 051 |
| Per-date hotel price matrix (a hotel list per departure) | Founder decision 2026-12-05: only a price stated on the departure itself; revisit when a source proves date-specific hotel prices |
| Several dates in the manual tour forms | Requirement covers extraction; manual entry stays one date |
| Per-departure fingerprints / cross-agency dedup | E1-8 has no reader yet |

## 5. Decisions and blockers

None — this brief is decision-complete. Recorded 2026-12-05: departure-specific pricing
means a price or availability stated on the departure; hotel prices stay shared across a
tour's departures.

## 6. Verification bar

- **One tour, five departures:** re-crawling namigasht target 1 with the new recipe leaves
  exactly one tour for `/tour/bali-singapore`, with 5 active departures. A second crawl adds
  no tour and no departure.
- **Next date advances:** set the first departure into the past in the dev DB and run the
  daily pass. The tour stays in `GET /public/tours` and its `departureDate` becomes
  1405-09-21.
- **Removed dates:** a crawl whose page lacks a date marks that departure `removed`. An
  incomplete run removes none.
- **Date filter:** `GET /public/tours?departureFrom=<a date in Dey 1405>` includes the tour.
- **Rendered:** the tour page lists the dates in fa and en, and the card shows «+۴ تاریخ
  دیگر», at desktop and 390px.
- **Regression:** a manual tour and a crawled tour without a `departures` group list, filter
  and expire exactly as before.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/tour-variants-and-pricing.md` (new departures section, next-departure rule); `docs/engine/e1-extraction-engine.md` §3 (DSL `departures` group); `docs/e1-state.md` visibility rule |
| Milestone status, blocker, or next step | `docs/e1-state.md` |
| Product scope, priority, or gate | none |
