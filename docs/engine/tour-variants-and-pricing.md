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
soldOut        boolean default false            per-variant "این آپشن پر شد", for every date (§11)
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
- Identity and freshness are untouched — those are genuinely product-level on all three
  pilot sites. Dates and capacity moved to the departure rows (§11).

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

## 8. Shared hotel catalog

One shared record per hotel property, which tour options point at. It lives in
`apps/core-api/src/hotel/`; crawled options link to it as [Crawl matching](#crawl-matching) describes.

- **Identity.** `HotelEntity.id` is the Monno hotel ID: permanent, never reassigned and
  independent of any source identifier. Hotels cannot be deleted or merged; the one
  reconciliation is linking a pending proposal (below), which keeps the proposal's row.
- **City.** Every hotel belongs to one catalog city (`CityEntity`), required. A missing city is
  added under Cities first ([Managing cities](locations.md#managing-cities)). The admin picker
  narrows by country and province, because equal city names exist (two `Kish` records in
  development). The list and duplicate warnings show city · province · country.
- **Names.** A required display `name`, plus optional Persian `nameFa` and Latin `nameEn`.
  Every name and every reviewed spelling is a `hotel_aliases` row: `name` rows mirror the
  name fields; `reviewed` rows are spellings an admin entered. Search and the duplicate check
  read only this table. `normalizeHotelName` applies the place-name lexical rules and drops a
  leading or trailing `هتل`/`hotel`, so "هتل ترنج", "Toranj Hotel" and "ترنج" compare equal.
- **Equal names are never merged.** Saving a name or spelling that another hotel already uses
  in any city is refused (`409 hotel.possible_duplicate`) unless the request sets
  `confirmDistinct` after the admin has seen the candidates. An edit checks only names the
  hotel did not already have, so a duplicate accepted once is not raised again.
- **Sharing and provenance.** `status` is `approved` (shared with every agency) for every
  admin-entered hotel; `origin` is `manual`. `adminFields` lists the values an admin supplied
  at creation or corrected later (`location` stands for the pin pair). A later source import
  must keep those values.
- **Agency proposals.** An agency that cannot find a hotel proposes a name and a catalog
  city from the tour form (`POST /hotels/me/proposals`). The row is `pending`, `origin`
  `agency`, `proposedBy` that agency, and is selectable by that agency at once. A retry
  returns the agency's existing pending proposal for the same normalized name and city
  (serialized with a transaction advisory lock) rather than a second row. Proposals skip the
  duplicate check: the agency cannot see other agencies' proposals, and the admin decides.
- **Visibility.** One rule on search, direct read and tour write: `approved` hotels are every
  agency's; a `pending` one is its proposer's only. Another agency's proposal reads as
  `404 hotel.not_found` and a tour write naming it is refused with
  `400 tour.variant.hotel_unavailable`, so an id confirms nothing. The agency projection
  (`CatalogHotel`) carries id, status, names, stars and city; never proposer, admin
  corrections or source evidence.
- **Review.** On `/dashboard/hotels` a platform admin approves a pending proposal
  (`POST /hotels/admin/:id/approve` → `approved`, shared) or links it to the approved hotel
  it duplicates (`POST /hotels/admin/:id/link {survivorId}` → `linked`, `linkedTo` set).
  Linking repoints every variant on the proposal to the survivor in place, in the same
  transaction, and changes nothing else on the variant. A linked id stays reserved: for its
  proposer it resolves to the survivor (so a form opened before the review still saves);
  for anyone else it is not found. Linked rows never count as duplicates. Only `pending`
  rows can be decided (`409 hotel.not_pending`).
- **Variant link and identity.** `TourVariantEntity.hotel` is a nullable relation. The agency
  form and the admin tour form (`/dashboard/tours`) both send `hotelId` per option through
  the same picker; an option without one has no catalog hotel. `hotelName` stays the option's saved text — what cards,
  travelers and order snapshots (`variantLabel`) show. Manual writes plan the option set
  before writing (`planVariants` in `tour.service.ts`):
  1. a row with a hotel matches the existing option offering that hotel with the same
     normalized room basis, and keeps its saved text, `variantKey` and id — this is what lets
     an option survive an admin link to a differently spelled survivor;
  2. otherwise a row matches by `variantKey` as before; a new selection keys on the catalog's
     display name, so attaching a hotel to an option of that name keeps the option. Rows with
     two different catalog hotels never merge;
  3. an unmatched row is a new option saved under the catalog's display name. When another
     hotel of the same name already holds the key, `#<hotelId>` is appended so both exist.

  An admin writes a tour on its agency's behalf, so its hotels are checked against what that
  agency may select: approved hotels and the agency's own proposals, never another agency's.
  The admin form adds a missing hotel on the Hotels page rather than proposing one. Neither
  an admin link nor a catalog correction rewrites an option's text, key, id, capacity or
  order snapshot; changing the offered hotel or room basis in the form follows the existing
  editing behavior (a new option). A new selection without stated stars takes the hotel's.
- **Pin.** `latitude`/`longitude` are the property's own point (double precision), optional
  and set or cleared together. Unknown is empty; the city's representative point is never
  copied into it.
- **Admin API.** `GET/POST /hotels/admin` (list filters `q`, `cityId`, `status`),
  `GET/PATCH /hotels/admin/:id`, the two review actions above and
  `GET /hotels/admin/duplicates?names=…&excludeId=…`, platform admin only.
  `GET /hotels/admin/catalog?q=&cityId=&agencyId=` is the admin tour form's picker: the agency
  search below, as `agencyId` would see it, or approved hotels only without it. `PATCH` changes
  only the fields sent and records each as an admin correction, so the client sends only
  what changed. The page is `/dashboard/hotels`.
- **Agency API.** `GET /hotels/me?q=&cityId=` searches names and reviewed aliases in every
  city, the given city (the tour's destination) first, then exact, prefix and contained
  matches; without `q` it lists that city's hotels. `GET /hotels/me/:id` and
  `POST /hotels/me/proposals`. All three are agency-scoped with `TOUR_WRITE`.

### Crawl matching

The crawl sink links a crawled option to a catalog hotel as soon as the source identifies
one property unambiguously (`tour/tour.hotel-match.service.ts`). It runs on every crawl of
a tour, for that tour's options that have no hotel yet; the founder settled the city rule
on 2026-12-04.

- **Trusted city.** The tour's destination resolved to exactly one catalog city, and the
  tour title names that city as whole words under any of its alias names. A destination
  alone is often the arrival point of a multi-stop trip (Muscat on a Maldives tour, Khoy on
  a Van tour), so it is not enough.
- **Exact name.** The option's text, through `normalizeHotelName`, equals a `name` or
  `reviewed` alias of exactly one `approved` hotel in that city. Contains or fuzzy matching
  never links; a pending proposal never links. Add the source's spelling as a reviewed
  alias, and the next crawl links the option.
- **In place.** A link sets `TourVariantEntity.hotel` and nothing else: the option's saved
  text, `variantKey`, id, capacity, price and order snapshots stay as they were, so a repeat
  crawl finds the same option. A linked option is never judged again, so a later crawl with
  weaker evidence cannot remove or replace its link. Tour-level hotel text without
  structured options creates no option.
- **Reasons.** Every judged option records `hotelMatch`: `matched`, or why it is unlinked —
  `hotel_missing`, `hotel_vague` (a star class, "or similar", "to be announced"),
  `city_unknown`, `city_ambiguous`, `city_unconfirmed` (a country, or a city the title does
  not name), `not_found`, `pending_only` or `hotel_ambiguous` (several approved hotels with
  that name in the city). Manual options and options crawled before this rule have none
  until their next crawl.
- **Review.** The Hotels review page groups active unlinked options by destination city
  and source hotel text via `GET /tours/hotel-matches/groups`. It shows the occurrence
  count and a source tour. A trusted-city group can suggest approved hotels from that city
  when the name matches after removing a trailing city alias or shares a complete name
  phrase. These candidates require review. The admin can also search the approved hotels
  in that city. `POST /tours/hotel-matches/groups/:variantId/confirm` rechecks the source,
  city, hotel and alias conflicts before saving the full source text as a reviewed alias.
  The next crawl uses that alias under the exact-match rule and links the current option
  in place. The per-option `GET /tours/hotel-matches` endpoint still provides row-level
  evidence. The admin tour's expanded hotel options show suggestions and already reviewed
  names. The review link opens the hotel review group for that option.

### Namad imports

Platform admins can start a direct import at `/dashboard/hotels/namad`.
Leave both filters blank to fetch every district in each available region, or choose
a province or free zone and optionally one district. The background download
checkpoints each district and applies eligible rows automatically. The history
shows progress, district batches and items awaiting review. Retrying a failed
download resumes the failed lookups. A district that returns an empty list adds no
hotels. The founder approved collection and commercial use for Monno on 2026-12-04.
[Namad public registry](https://namad.mcth.ir/)

Each district batch stores the observed public hotel list fields, source URL,
observation time, query scope IDs and labels, administrative levels, hotel type `"1"`
and coordinate order `"lat,lng"`. The operator snapshot API accepts a single
file of up to 30 rows and 90 KB.

- **Identity.** The trimmed text establishment code keys the Namad identity. The
  public row ID is retained for detail lookups and to catch a changed code or
  conflicting row. Missing or conflicting identifiers require source review.
  An older snapshot cannot replace a newer observation. A review can attach the
  identity to an existing approved hotel's ID, preserving its tour-option links.
  A new import has `origin: namad`. An existing hotel retains its original origin.
- **City.** Look up the country by `IR`. For an ordinary province, match its
  normalized Persian or English name. An automatic settlement match needs one
  distinct exact alias target in that province and consistent locality evidence.
  An explicitly tagged city in a Namad address can supply settlement evidence
  when the address corroborates the province. Free zones, county-only records
  and records without settlement evidence require review
  unless a reviewed mapping exists or the same source identity was already
  imported under the same query scope. Scope and address conflicts still require review.
  The existing Cities picker searches by country, province when known and text.
  A reviewed mapping stores source scope, target, operator and evidence. County
  mappings are per establishment. A manual city under IR works when reference
  data is missing. This lookup leaves worldwide tour resolution unchanged.
- **Fields.** Use the public list values when the detail endpoint is empty.
  Official values and the observation time remain available in the admin
  detail. `adminFields` protects manual corrections from reimport, and a
  source gap leaves the existing catalog value in place. Registry activity
  and reception evidence have no effect on tour prices or capacity.
- **Pin.** WGS84 is stored as latitude and longitude. Compare the source point
  to the representative city point to flag displacement or likely reversed
  coordinates. The pilot uses 30 km as an outlier threshold and 100 m as a
  discrepancy threshold against an existing pin. A city match alone does not
  prove a hotel's position. Namad's `0,0` placeholder leaves the catalog pin
  empty or preserves the existing pin. Repeated and conflicting points require
  review. A verified hotel or agency point is preferred when the Namad pin is
  missing or suspect. Point provenance records source, evidence, precision and
  review state separately. A verified point survives a source gap. A reviewed
  decision to ignore a particular Namad map value can be reused on reimport.
- **Run.** Under `/hotels/admin/namad`, `POST /downloads` starts the direct import,
  `GET /downloads` lists executions, and `GET /downloads/:id/runs` lists district
  batches. A district batch uses the same apply and review workflow as a saved
  operator snapshot. `POST /preview` is read-only.
  `POST /runs` saves the snapshot and preview for review. `GET /runs` and
  `GET /runs/:id` reopen the history and its evidence. Review a row with
  `PATCH /runs/:id/rows/:index`, using its revision, and confirm, cancel or
  retry with `POST /runs/:id/{confirm,cancel,retry}`. Confirmation writes the
  eligible batch and its final counts in one transaction. The saved applying
  state lets the worker resume after a restart. Changes after preview return
  the affected rows to review. Cancellation before apply has no catalog effect.
  The Hotels list supports `source`, `reviewState` and exact `namadCode` filters.

For the operator CLI, use `pnpm --silent --filter core-api hotels:namad`. The
`capture scope.json` command writes a snapshot to stdout. The scope file
contains only `parent` and `child` objects. For Bandar Abbas these are
`{"id":"28","label":"هرمزگان","level":"province"}` and
`{"id":"314","label":"بندر عباس","level":"settlement"}`. Capture sends
`{"cityId":"314","eghamatTypeId":"1","title":"","hasCapacity":false,"star":"-1"}`
for that [public list query](https://mystdash.mcth.ir/api/Eghamat/GetList).
With a platform-admin access token in
`NAMAD_ADMIN_TOKEN`, run `preview snapshot.json`, `create snapshot.json`,
`history`, `get RUN_ID`, `review RUN_ID ROW_INDEX decision.json`,
`confirm RUN_ID`, `cancel RUN_ID` or `retry RUN_ID`. `NAMAD_API_URL` defaults to
`http://localhost:4000/api/v1`. Review row indexes start at zero.

For an offline OpenStreetMap comparison, download the
[Geofabrik Iran extract](https://download.geofabrik.de/asia/iran/) and run
these [Osmium commands](https://docs.osmcode.org/osmium/latest/osmium-export.html):

```sh
osmium tags-filter iran-latest.osm.pbf nwr/tourism=hotel -o hotels.osm.pbf
osmium export -a type,id --geometry-types=point,polygon -f geojsonseq hotels.osm.pbf -o hotels.geojsonseq
pnpm --silent --filter core-api hotels:namad osm-candidates RUN_ID hotels.geojsonseq
```

The CLI compares normalized names and aliases near a verified city and reports
the addresses, public phones and websites available for comparison. Confirm
that a candidate is the same property before selecting it as a fallback. A node
and a building footprint can describe the same property. Record footprint
precision for a point taken from the outline. If a reviewed OSM-derived point
is used externally, retain the attribution and resolve any applicable ODbL
derivative-database obligations first. [OpenStreetMap copyright and licence](https://www.openstreetmap.org/copyright)

## 9. Mixed-currency prices

**Status: implemented 2026-12-05.** Some agencies state one price in two currencies that
are paid together: Namigasht's `bali-singapore` lists each hotel as
`990 دلار + 149,900,000 تومان` (hotel in dollars, flight in toman). Reading only the bold
amount stored `990 IRT`, a price ~450× too low.

- **Model.** `priceAmount`/`priceCurrency` hold the main amount, the one written first.
  `priceAddOnAmount`/`priceAddOnCurrency` hold the component after the `+`, on tours and
  variants. A tour range also stores `priceToAddOnAmount`; `to` always shares `from`'s
  currencies. A single-amount price has a null add-on.
- **Extraction.** `detectCurrency` returns the currency written first, not the first in
  its table, so the mixed text yields `USD`. A recipe reads the add-on with two more
  fields over the same text, `priceAddOnAmount` (`parsePrice`) and `priceAddOnCurrency`
  (`detectCurrency`), each with a regex that needs a digit after the `+`
  (see `namigasht.recipe.json`). `+ نرخ پرواز` therefore stays an absent add-on, not a
  failure. Whenever the sink reads a price it also decides the add-on: absent means null,
  so a source that drops the `+` part clears the stored one.
- **Range.** Options rank by their toman value when every one converts at current rates;
  otherwise only options in the first option's currencies rank, by main amount then
  add-on (exact when add-ons are equal, as agencies write them). `deriveTourPriceRange` in
  `tour.variant.helper.ts`.
- **Display.** Every surface shows the price as stated, both parts: public cards and tour
  page, booking options, my-tours, the admin list, lead references and partner offers.
  Nothing converts for display.
- **Exchange rates.** `apps/core-api/src/exchange-rate/` stores toman rates for USD, EUR
  and AED from arzdigital (`GET https://api.arzdigital.com/v1/prices`, header `X-API-Key`
  from `EXCHANGE_RATE_API_KEY`, `price_irt` is toman). The free plan allows 300 calls a
  day; one call per 15 minutes (96/day) fetches all three. The spacing is read from the
  newest stored `checkedAt` under an advisory lock, so restarts and extra processes do not
  call again. A new provider `updated_at` adds a row; an unchanged one only moves
  `checkedAt`. Rows are kept for provenance. IRT and IRR (÷10) are fixed.
- **Selling.** A price is sellable when it converts whole to toman: `toToman` sums every
  component at rates the provider updated within 24 hours, rounded up to a whole toman,
  and never returns a partial sum. Without a key or a current rate the tour cannot be
  opened to partners (`currency_unsupported`) and an open one takes the quote path. The
  payment, payable and settlement stay in toman; nothing downstream changes.
- **Order snapshot.** Every order stores the listed price as stated
  (`listedPriceAmount/Currency/AddOnAmount/AddOnCurrency`) and `exchangeRates`, the
  `{currency, tomanRate, observedAt}` behind `amountMinor`: the rates checkout converted at,
  or on the quote path those current when the agency set the amount, which its prefilled
  suggestion was converted at. Checkout, the traveler's order and the agency's booking show
  the listed price and rate under the toman amount.
- **Manual entry.** Both forms take the price currency (IRT, USD, EUR, AED: the
  convertible set) and an optional second amount in another currency
  (`PriceCurrencyFields`, `apps/pwa/src/components/tour-price/`). The agency form states one
  currency and one add-on for the whole tour, and the server applies them to every priced
  option (`withTourCurrency`); the admin form states them per option. An add-on needs both
  its amount and currency (`tour.price_add_on_incomplete`) and a currency other than the main
  one (`tour.price_add_on_same_currency`). Manual writes range options with current rates,
  as the crawl does.
- **Not done.** Public listing price filters and sort still compare `priceAmount` across
  currencies; storefront price bounds keep plain toman prices only.

## 10. Price basis default

Many sites never say what a price is for, though by Iranian industry convention a
«دو تخته» column is per person. `AgencyEntity.defaultPriceBasis` (default `per_person`)
answers for them (founder, 2026-12-05).

- `effectivePriceBasis(source, tour)` in `tour.price.ts` returns the variant's or tour's
  stored basis. A hotel option stored as `unknown` is priced like its tour (2026-12-11):
  the agency form states one basis for the whole tour and sends options without one, so
  without this no hand-entered tour with options could take instant checkout. Only
  `unknown` still unknown on a crawled tour (`sourceChannel` set) becomes the agency's
  default: a basis the page stated wins, and a manual tour's «نامشخص» was a choice.
- It is resolved on read and never written to `priceBasis`, so a stored value always means
  "stated" and changing the setting takes effect at once, with no backfill or crawl.
- Public tour and storefront payloads, my-tours, partner offers, the booking path and the
  quote prefill all read it; each must have `tour.agency` loaded. The admin tour list shows
  the stored value.

## 11. Departures

A source that offers one tour on several dates is still one tour (identity stays
`(agency, channel, externalId)`; dates never create tours). Its dates are
`TourDepartureEntity` rows, unique per `(tour, departureDate)`, each with its raw date
texts, an optional return date, an optional price (mixed prices as in §9), its capacity
and a `sourceStatus`. Every tour has at least one row. A tour that announces no date has one
undated row (`departureDate` null, any raw date text kept), which counts as upcoming.

- **Agency-entered tours.** The agency form sends every departure date as a complete set,
  each with a return of that date plus the tour's `nights` (one trip length per tour).
  `TourService.applyDepartures` merges by date like the sink: a listed date is created or
  reactivated; an upcoming date left out is deleted, or marked `removed` when a booking
  references it, so the booking keeps its date. Past rows are never touched. Omitting
  `departures` leaves the rows as they are; an empty set leaves the undated row.

- **Next departure.** The tour's `departureDate`/`returnDate` (and raw texts) are derived
  from its rows: the earliest active departure today or later, else
  the latest active one, else the latest of all. Sorting, cards and both fingerprints (§4)
  use it. The sink derives it on each crawl; `TourDepartureService` also moves it at
  midnight and at startup, so a tour does not advertise a past date while it waits for the
  next crawl.
- **Listing and filters.** A tour is listed while one active departure is undated, or today
  or later. `departureFrom`/`departureTo` match any dated one in the range. The query and predicate
  forms are in `tour.visibility.ts`; a caller of `tourListingBlocker` must load
  `departures`.
- **Removal.** A date the page no longer lists becomes `removed` on the first complete run
  (no `candidate_removed` step), and returns to `active` when listed again. An incomplete
  run removes nothing. A page yielding no parsed date at all also removes nothing: that is
  an extraction gap, such as a redesigned date picker. Two cases retire a row without a
  complete run: the undated row once the page states dates, and the only date of a tour
  whose page now states one other date.
- **Price.** A departure price is stored only when the source states one on the departure
  itself. Hotel options and their prices are shared by all dates, because no source has
  proven date-specific hotel prices, so with options a departure price is display-only;
  without options it is what a booking of that date charges.
- **Capacity lives on the date** (founder, 2026-12-12; `tour.availability.ts` holds the rule
  as a predicate and as SQL). A row has `soldOut` and an optional `seatCapacity`, the seats
  for sale on Monno, which the crawl never writes. A date is sold out when it is flagged or
  when orders hold every counted seat; null means no count, and the agency confirms seats.
- **A hotel option has only `soldOut`**, for every date. A hotel full on one date alone cannot
  be stated: 2 of 31 tours had several dates and several hotels when this was decided.
  Revisit with more agencies.
- **The tour stores no capacity.** It is sold out when every upcoming date is, or every
  active option is. Marking "the tour" full marks its open dates.
- **Who owns a flag.** `soldOutConfirmedAt` is set when a person states it, on a date or an
  option, and the crawl stops writing that flag for good. If the undated row of a tour
  carries a person's flag when its dates are first found, the new dates inherit it; a seat
  count is not inherited.
- **Source vocabulary.** Recipes emit `capacityStatus` (`available`, `filled`, `unknown`),
  and only the sink reads it: `filled` is sold out. A page-level `filled` covers every date
  the page does not call `available`.
- **Display.** The public payload carries upcoming active departures, soonest first, with
  `soldOut` and, only at 1 to 5, `seatsLeft`. The tour page lists two or more, the card adds «+N تاریخ دیگر», and my-tours and the admin list show
  the count.
- **Booking** chooses a departure, counts seats per date and snapshots the booked dates
  ([partner-sales.md](partner-sales.md) §Bookings).
