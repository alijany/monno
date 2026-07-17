# Tour Variants & Pricing — Data-Model Revision (proposed M2.5)

**Status: proposed** (decision recorded 2026-07-13, after the M2 gate). Not implemented yet.
This doc is the design; `docs/e1-state.md` tracks whether it has landed.

## 1. The problem

M2 proved the DSL against three real sites, and in doing so exposed a modeling gap: the
current `TourEntity` assumes **one tour = one price**, but on real agency sites the actual
sellable unit (the SKU) is a **combination** — typically *flight + hotel option (+ room
occupancy)*. The tour page is a *product* with a **price range**, not a price:

- **namigasht**: one tour page lists multiple hotel options in a structured table, ranked
  ascending by price. The page's headline price is "از قیمت" (starting from) — the cheapest
  combination.
- **mahbantour**: the same concept exists but only as free-text prose, inconsistent across
  pages (confirmed in M2 — not reliably extractable).
- **tukansafir**: WooCommerce products; mostly single-option today, but the platform
  natively supports variations, so multi-option tours are one admin click away.

M2 worked around this by flattening to **one Tour row priced at the cheapest option**, with
`hotelName`/`hotelStars` left null for multi-option tours (see the M2 gotcha in
`docs/e1-state.md`). That was correct for proving the DSL, but it's wrong to build on:

- **Price index / "بهترین معامله"** (the MVP spearhead): comparing a 3★ starting price
  against a 5★ single price is exactly the misleading comparison the product exists to kill.
- **Dedup (E1-8)**: "the same market tour" across agencies is really *the same
  destination+hotel+dates combination* — a variant-level identity. The current fingerprint
  (which includes `hotelName`) is a variant fingerprint stapled onto a product row.
- **M3 validation**: the LLM ground-truth schema and regression sets are about to be built
  against the tour schema. If they bake in the flat model, this revision later means
  redoing M3's labeled samples and gate math.

That last point is why this lands **now, as M2.5 before M3** — the cost of the change is
at its minimum today (66 pilot rows, no dedup UX, no validation sets yet) and grows with
every milestone that reads the schema.

## 2. The model

### Concepts

| Concept | Entity | Meaning |
|---|---|---|
| **Product** | `TourEntity` (revised) | What the agency markets: one tour page/post. Carries identity, destination, dates, nights, flight, capacity, and a **derived price range**. |
| **Variant (SKU)** | `TourVariantEntity` (new) | One sellable combination under a tour: hotel option (+ occupancy/room basis where the site states it), with its own price. |

Every tour has **0..n variants**:

- 0 variants — price known only as a headline/range (mahbantour prose case), or not at all.
  The tour-level price fields still hold whatever the page states. Never guessed.
- 1 variant — the common single-hotel tour. Same shape, no special case.
- n variants — the namigasht table case.

### `TourVariantEntity` (new)

```
tour           ManyToOne → TourEntity          (cascade delete with tour)
variantKey     string                          identity within the tour (see below)
hotelName?     string
hotelStars?    number
roomBasis?     string                          e.g. دو تخته / سینگل, verbatim-normalized
flightType?    string                          only when it differs per variant
priceAmount?   bigint
priceCurrency  string  default 'IRT'           via detectCurrency, never const (M2 lesson)
priceBasis     enum    (reuse TourPriceBasis)
capacityStatus enum    (reuse TourCapacityStatus, default UNKNOWN)  per-variant "این آپشن پر شد"
sortOrder      number                          source page order (sites rank by price)
fingerprint?   string                          cross-agency SKU identity — see §4
sourceSeenAt   timestamp                       same freshness semantics as tours
sourceStatus   enum    (reuse TourSourceStatus) variant disappeared from page ⇒ REMOVED
raw?           json                            untouched extracted group, for re-processing
unique (tour, variantKey)
```

Same invariants as `TourEntity`: extractable fields nullable, explicit unknown, upsert
never lets an extraction gap overwrite previously-stored values.

**`variantKey`**: sites don't give variants stable IDs, so identity within a tour is the
normalized `(hotelName, roomBasis)` pair (the same normalization as
`tour.fingerprint.ts#normalizePart`). If both are missing the row is not a variant — fold
it into the tour-level price instead of inventing an anonymous SKU.

### `TourEntity` changes

- `priceAmount` → **semantics change, not a rename**: it is now explicitly the *starting*
  price ("از قیمت"). Add `priceToAmount?` (bigint, nullable). When variants exist, the
  sink derives both from `min/max(variant.priceAmount)` and they are read-only in practice;
  when no variants exist they hold whatever the page states directly.
- `hotelName` / `hotelStars` stay, but their contract changes: filled **only when the tour
  has exactly one hotel** (single-variant tours get it denormalized by the sink for cheap
  list rendering; multi-variant tours keep them null). This preserves every existing read
  path and the tours list UI unchanged.
- Everything else (identity, capacity, dates, freshness) is untouched — those are genuinely
  product-level on all three pilot sites.

## 3. DSL v2: the repeated-group construct

DSL v1 emits one flat item per detail page; variants need "extract a *list of groups* from
one page". Add to the item page-type:

```jsonc
"variants": {
  "scope": ".hotel-options table tbody tr",   // selector matching N nodes
  "fields": {                                  // same ranked-rules shape as top-level fields,
    "hotelName":  { "rules": [ { "selector": "td.hotel", "transform": ["trim"] } ] },
    "hotelStars": { "rules": [ { "selector": "td.hotel .stars", "attr": "data-stars", "transform": ["toInt"] } ] },
    "roomBasis":  { "rules": [ { "selector": "td.room", "transform": ["trim"] } ] },
    "priceAmount":   { "rules": [ { "selector": "td.price", "transform": ["normalizeDigits", "parsePrice"] } ] },
    "priceCurrency": { "rules": [ { "selector": "td.price", "transform": ["detectCurrency"] } ] }
  }
}
```

Rules for the executor:

- Field selectors inside a group resolve **relative to the scope node only** — this is the
  mahbantour related-cards lesson (scoping bugs silently extract other tours' data)
  applied preemptively.
- `variants` is optional; absent ⇒ v1 behavior byte-for-byte. Existing recipes stay valid —
  this is additive, no recipe migration.
- A group node where *no* field rule matches is dropped silently (header/spacer rows); a
  group with some fields is kept with explicit nulls, and per-field fill-rate health
  accounting extends to variant fields (namespaced `variants.hotelName` etc.) so M5's
  drift detection covers them.
- Keep it out of `detect` and identity — variants never define page identity.

Schema note: mirror the construct in both `recipe.schema.ts` (zod) *and*
`recipe.types.ts` by hand — the two-file sync rule from M2 applies.

## 4. Fingerprints: split product vs. SKU identity

Current `computeTourFingerprint` hashes `(destination, hotelName, departureDate,
returnDate, nights, flightType)` — with hotel in it, that's SKU identity. Split it:

- **Variant fingerprint** = the current formula, computed per variant (fed by variant
  hotel + tour dates/destination/flight). This is what E1-8 dedup actually compares:
  "agency A and agency B are selling the same Kish 5★ Dariush, 4 nights, 23 مرداد."
- **Tour fingerprint** = same formula **minus hotel** (destination, dates, nights,
  flightType). Groups "the same market trip" for range comparison ("این مسیر از X تا Y").

Both computed from day one, same rationale as before: dedup stays a query, not a
migration. Existing stored fingerprints become invalid — see migration below.

## 5. Sink & API changes

- **`TourSink`**: after upserting the tour, upsert variants by `(tour, variantKey)`;
  variants present last crawl but missing now → `sourceStatus: REMOVED` (not deleted —
  same soft semantics as tours); derive `priceAmount`/`priceToAmount` and the
  single-variant `hotelName` denormalization; keep the no-overwrite-on-gap rule per
  variant field.
- **`/tours` API**: embed variants (ordered by `sortOrder`) in the detail response; list
  response gains `priceToAmount`. Manual entry (E1-6) gets optional variants in the DTO —
  operators transcribing a Telegram post see hotel options constantly.
- **PWA tours page**: render "از X" (+ "تا Y" when present); variant table in a detail
  view can wait — not part of M2.5's gate.

## 6. Migration & sequencing

- **Schema migration**: additive (new table + one nullable column). Auto-generated by
  `MigrationService` per the boilerplate flow.
- **Data migration: none.** The 66 stored rows are pilot data; re-run `seed-pilot.ts`
  after updating the recipes. Recompute/null fingerprints in the same re-crawl.
- **Recipes**: namigasht gains a `variants` group (its hotel table is structured);
  tukansafir and mahbantour stay v1-shaped (tukansafir single-option; mahbantour prose —
  explicitly *not* extractable, do not force it).
- **Order of work**: schema+entities → DSL v2 group in schema/types → executor group
  extraction (+health namespacing) → sink → namigasht recipe → re-run pilots →
  update M3 plan so the ground-truth schema includes a `variants` array (variant
  `priceAmount` counts toward the ≥95% price gate).

## 7. Explicitly out of scope

- Occupancy/pax pricing matrices (per-adult/child/infant grids). **Correction (2026-07-13,
  from live namigasht DOM):** namigasht *does* publish this structurally — each hotel's
  `li.hotel` carries several `.hotel__price` blocks (دو تخته / یک تخته / کودک با تخت / کودک
  بدون تخت). M2.5 still defers it: a variant is one hotel priced at its **first block (دو
  تخته / double occupancy)** — the market "از قیمت" per-person-double basis — and `roomBasis`
  records which occupancy the price is. The other occupancy prices are preserved in the
  variant `raw` for a future occupancy-matrix construct (DSL v3), not modeled as separate
  rows now. Promote when the traveler UX needs to price a specific occupancy.
- Surfacing variant choice in the traveler-facing UX — Phase 2, with dedup.
- Charter-flight or hotel inventory as independent entities ("سنجش مستقل اجزای تور" from
  the MVP doc) — that's a separate sourcing pillar, not this schema.
