# Project State

Living status file for AI agents continuing this work. Read this first, then the doc it
points you to for the task at hand — don't re-derive architecture decisions already made.

**Read order for a new session:**
1. This file (current status, what's next).
2. `CLAUDE.md` (repo conventions — lint is the verification loop, not build/test).
3. `docs/product/project-overview.md` + `docs/product/mvp-plan-b2b-platform.md` (product
   context, backlog IDs like E1-9).
4. `docs/engine/e1-extraction-engine.md` (the E1 architecture + M0–M6 milestone plan this
   state file tracks).

---

## Where we are

Executing the E1 (تور engine / website extraction) plan from
`docs/engine/e1-extraction-engine.md`. **M0, M1 and M2 are done.** M2.5 (inserted
2026-07-13 after the M2 gate) is next, then M3.

| Milestone | Status | What it is |
|---|---|---|
| M0 | ✅ done | Boilerplate adjustments the rest of the plan needs |
| M1 | ✅ done | Tour + agency modules (schema, sink, read API, manual entry) |
| M2 | ✅ done | Recipe DSL v1 + executor (http engine); hand-written recipes proven on 3 real pilot sites |
| M2.5 | 🔨 code landed, live re-verify pending | Tour variants (SKU) data-model revision — `docs/engine/tour-variants-and-pricing.md` |
| M3 | ⬅ next (after M2.5 re-verify) | Validation harness (LLM ground-truth comparison, accuracy gate, regression-set storage) |
| M4 | not started | AI recipe generation (analysis agent → draft → M3 validation → human approval) |
| M5 | not started | Drift + repair loop (health reports → failure records → scoped repair) |
| M6 | not started | Browser-engine (Camoufox) recipes for JS-rendered sites |

Backlog mapping (`docs/product/mvp-plan-b2b-platform.md`): M1→E1-1, M2→E1-9, M3→E1-3/E1-10,
M4→E1-10, M5→E1-11, M6→E1-12.

**Important sequencing constraint (don't skip):** M2 must happen *before* M4. Hand-author
recipes for real agency sites first, with zero AI cost, to prove the DSL can express the
market's actual site shapes — the core design risk — before building the generator around
it. If M2 struggles to express a real site, that's a signal to revisit the DSL, not to push
through to M4.

---

## What exists now (M0 + M1)

### M0 — boilerplate adjustments
- `apps/core-api/src/crawler/targets/crawl-target.entity.ts` — `siteKey` unique constraint
  → plain index (many targets can now share one provider, e.g. `agency-site`).
- `apps/core-api/src/ai/ai.service.ts` — `completeStructured<T>()`: JSON-schema
  `response_format`, validate-and-retry loop, accumulated token/cost across attempts.
- `apps/core-api/src/extraction/` — scaffold module owning the `extraction-ai` Bull queue
  (separate from the crawl queue) and the shared `agency-site` siteKey constant. No
  providers/processors yet — those land in M2/M4/M5.
- `apps/core-api/src/crawler/jobs/crawl-health.types.ts` — the crawler→AI failure contract:
  typed failure classes (`FETCH_*` never triggers AI repair; `DETECT_FAILED` /
  `NAV_BROKEN` / `FIELD_MISSING` / `FIELD_INVALID` / `VOLUME_ANOMALY` do, each scoped to a
  recipe rule) plus per-field fill-rate health. Wired into `CrawlJobEntity.stats.health`
  (additive JSON field, no schema break).

### M1 — agency + tour modules
- `apps/core-api/src/agency/` — `AgencyEntity`, `AgencyChannelEntity` (website/telegram/
  instagram/bot/manual, with `optIn` + `consentAt`), admin CRUD at `/agencies`. A website
  channel links to a `CrawlTargetEntity` via `crawlTarget`.
- `apps/core-api/src/tour/` — the E1-1 schema (`TourEntity`): nullable extractable fields
  (explicit "unknown", never guessed), two-layer identity —
  `(agency, channel, externalId)` for per-agency change tracking, `fingerprint`
  (`tour.fingerprint.ts`) for cross-agency dedup (E1-8, computed from day one even though
  dedup UX is Phase 2) — plus capacity/freshness fields E8 needs later.
  `tour.sink.ts` (`TourSink`) implements `CrawlResultSink`, registers itself for the
  `agency-site` siteKey (`tour.registration.ts`), resolves the owning agency through the
  channel linked to the crawl target, **refuses to ingest if that channel has no recorded
  opt-in**, and upserts without letting an extraction gap overwrite previously-stored data.
  Admin API at `/tours` (list/filter, manual entry for E1-6 groundwork, one-step capacity
  flip for E1-4 groundwork).
- `apps/pwa/src/app/dashboard/tours/` — tours list page (explicit "نامشخص" rendering,
  per-row capacity flip, create-tour modal), registered in the sidebar
  (`dashboard.constants.route-groups.tsx`).

---

## M2 — what landed (all under `apps/core-api/src/extraction/`)

- **Recipe DSL v1** — `recipe/recipe.schema.ts` (zod, runtime validation with per-path
  issues) + `recipe/recipe.types.ts` (hand-authored TS shapes — zod inference degrades
  to all-optional under this project's `strictNullChecks: false`, so the two files must
  be kept in sync by hand). Page-type graph, follow/paginate navigation, ranked field
  fallbacks (css / jsonLd path / const), ranked identity strategies (url-pattern /
  selector / content-fingerprint), fill-rate assertions, per-recipe http options.
- **Transform library** — `transforms/transform.library.ts`. Whitelist (the sandbox
  boundary): `trim`, `normalizeDigits`, `toInt`, `parsePrice`, `parseDate:jalali|gregorian`,
  `absoluteUrl`, `mapEnum:capacity`, `detectCurrency`. All pure; `null` = "no confident
  value" (never guess) — `detectCurrency` in particular exists because hardcoding a site's
  "usual" currency is a guess: read it off the price text every time (see gotchas below).
- **Executor** — `executor/recipe-executor.ts` (BFS, visited-set, same-site guard,
  depth/URL/paginate caps, per-field health accounting, typed+aggregated failure
  records) and `executor/recipe-crawler.provider.ts` registered under `agency-site`
  (`extraction.registration.ts`). Health reports flow through the new
  `CrawlContext.reportHealth` port into `CrawlJobEntity.stats.health`.
- **Versioned recipe store** — `recipe/recipe.entity.ts` (immutable versions,
  draft→active pointer flip; unique `(target, version)`), service + admin API at
  `/extraction/recipes` (create draft = zod-validate, `POST :id/activate`).
- **Pilot recipes** (in `recipes/*.recipe.json`, each with a `$comment` documenting the
  site's quirks): namigasht.com (custom SSR; needs `http.insecureTls` — broken cert
  chain), tukansafir.com (WooCommerce; identity = WP post id from `link[rel=shortlink]`),
  mahbantour.com (custom SSR; identity = its own کد تور; **detail pages embed
  related-tour cards — selectors must stay scoped or they extract other tours' data**).
- **Dev harnesses** — `tools/run-recipe.ts` (run a recipe file against a live site, no
  DB; use this when authoring recipes) and `tools/seed-pilot.ts` (seed agency+opt-in
  channel+target+recipe and run a real job through queue→provider→sink).

**M2 gate evidence (2026-07-12, live sites):** namigasht 231 unique tours / 62
destinations; tukansafir full catalog 12 tours; mahbantour 93 tours incl. 20 nature
tours. End-to-end through Bull queue + TourSink: 66 tours persisted across the 3
targets, re-crawl upserts (12 found → 12 skipped, no dupes), fingerprint computed
exactly where destination+date exist (E1-8), opt-in enforced by sink.

**Re-verified + improved same day** after re-checking all 3 sites against the recipes
(all fields now at or near 100% fill on live samples):
- namigasht: `priceAmount`/`priceCurrency` were silently wrong for ~10-15% of tours —
  a minority (hard-currency hotel-only packages, e.g. some Antalya tours) price in
  دلار and exclude the flight, but the recipe hardcoded `priceCurrency: "IRT"`. Fixed
  by reading currency off the price text (`detectCurrency`) instead of assuming it —
  **lesson: never `const` a currency field even when one currency dominates.**
- tukansafir: `nights` was 58% via title-regex; the product attributes table has a
  structured `مدت اقامت` attribute — now the first-ranked rule, regex kept as fallback.
- mahbantour: `departureDate`/`returnDate`/`nights` were unfilled (assumed JS-only,
  wrong) — a static "سفر در یک نگاه" itinerary table on `/tour/` pages (absent on
  `/nature-tour/`) has them in plain HTML; now extracted at 100% fill. Also: the
  `.ribbon` "موجود" badge does **not** reflect real availability — it still said
  "موجود" on a page whose own `.expired-tour` banner said the tour had expired, and a
  third status "محدود (N نفر مانده)" (limited seats, still bookable) exists beyond
  available/filled. `capacityStatus` now checks `.expired-tour` first, ribbon second,
  with a tighter regex distinguishing available/limited/filled/expired.

Gotchas a fresh agent should know:
- None of the 3 pilot sites actually paginates (menus/`?per_page` instead) — the DSL/executor
  support next-link pagination but it's unproven against a real paginating site.
- Fields that exist **only on listing cards** are not expressible in DSL v1 (items are
  emitted from detail pages only) — but check the detail page harder first: what looked
  like a listing-only field for mahbantour (dates) turned out to have a static detail-page
  source we'd missed. Confirm true JS-only rendering before writing this off.
- Multi-hotel/multi-option tours (namigasht: structured, ranked ascending by price;
  mahbantour: same concept but only as unreliable free-text prose, confirmed inconsistent
  across pages) are modeled as **one Tour row priced at the cheapest option**, matching
  each site's own "از قیمت" (starting from) framing — not one row per hotel choice. The
  extra cost for a better hotel is a booking-time upsell the agency handles manually, not
  a separately marketed/discoverable tour. `TourEntity.hotelName`/`hotelStars` stay
  optional/unfilled here rather than naming a specific hotel that isn't really "the tour."
  Revisit only if product wants to surface hotel choice inline (would need a DSL v2
  repeated-group construct, not a v1 field).
- Empty category pages (mahbantour has ~9 empty tags) legitimately fail `detect` and show
  up as DETECT_FAILED with a count — M5's escalation policy must treat "minority of pages
  of a type" differently from "all pages of a type" or empty categories will queue repairs.
- The devcontainer resolves some Iranian sites through a proxy (fake-IP range) and
  namigasht's cert chain fails verification either way — its recipe sets `http.insecureTls`.
- All 3 sites rate-limit request bursts (namigasht 403'd after ~25 rapid unpaced
  requests during ad-hoc debugging) — always crawl through the recipe's own
  `politeness.crawlDelayMs`, never hand-loop curl against these sites without a delay.

---

## M2.5 — what landed (2026-07-13)

Decision (post-M2 review): the flat one-tour-one-price model is wrong — the real sellable
unit is the flight+hotel combination; the tour is a product with a price *range*. Full
design in **`docs/engine/tour-variants-and-pricing.md`**. Implemented:

- **`TourVariantEntity`** (`tour/tour-variant.entity.ts`) — the SKU: hotel option + room
  basis + own price/currency/basis/capacity, `variantKey` = normalized `(hotelName,
  roomBasis)` unique per tour, own `fingerprint`, soft `sourceStatus`. Tour gains
  `priceToAmount` (top of range) + a `variants` OneToMany (ordered by `sortOrder`);
  `hotelName`/`hotelStars` are now *denormalized only for single-option tours*.
- **Fingerprint split** (`tour.fingerprint.ts`): `computeTourFingerprint` is now
  product-level (hotel-agnostic); new `computeVariantFingerprint` is the SKU-level identity
  E1-8 dedup actually compares. `normalizePart` exported; `computeVariantKey` +
  `applyTourPricing` (shared min→max range + single-hotel denorm rule, used by both sink
  and manual entry) live in `tour.variant.helper.ts`.
- **DSL v2** (`recipe.schema.ts` + `recipe.types.ts`): additive `variants` repeated-group
  on item page types — `{ scope, fields }`, field selectors resolve **scope-relative** via
  the executor's new `scope.find()` path. Absent ⇒ v1 behavior byte-for-byte; existing
  recipes unchanged and still valid.
- **Executor** (`recipe-executor.ts`): `extractVariants` emits `data.variants[]`; a scope
  node where no field matches is dropped (header/spacer) so it can't pollute fill rates;
  per-field health namespaced `variants.<field>`.
- **Sink** (`tour.sink.ts`): maps `data.variants`, applies the shared pricing rule, upserts
  variants by `(tour, variantKey)` with the same no-overwrite-on-gap + soft-REMOVE
  semantics as tours; keyless rows fold into the price range instead of becoming anonymous
  SKUs. Read API (`GET /tours/:id`) embeds ordered variants; `CreateTourDto` accepts manual
  `variants[]` (E1-6).
- **namigasht recipe**: `variants` group added. tukansafir/mahbantour untouched (single-
  option / prose-only — correct to leave v1).

Verified: `pnpm lint` (type-check + eslint) clean. Schema migration is **additive** (new
`tour_variant` table + `tour.price_to_amount` column) and auto-generates on next dev-server
start via `MigrationService` — not yet run here (no DB in this session).

**Remaining to close the M2.5 gate (needs the devcontainer's proxy network + DB, absent in
the authoring shell):**
1. Start the dev server once to generate+run the additive migration.
2. Re-seed the 3 pilots (`seed-pilot.ts`) — a plain fetch from outside the devcontainer 403s
   (proxy-only, as the M2 notes warn), so this must run *inside* the devcontainer.
3. **Verify the namigasht variant selectors against the live DOM** with `run-recipe.ts`:
   the price/currency selectors reuse the proven top-level ones (trusted), but
   `hotelName`/`hotelStars`/`roomBasis` were authored **without live-DOM access** and are
   provisional (flagged in the recipe `$comment`). If a hotel selector is wrong the row
   safely folds into the price range (no wrong data), but SKU rows won't be created until
   the selectors are confirmed. Confirm ≥1 tour yields multiple variant rows with a real
   `priceToAmount > priceAmount`.

Two companion discovery docs also landed 2026-07-13 (read if touching onboarding or
product strategy): `docs/discovery/agency-site-standards.md` (tiered acceptance bar for
agency websites — Tier 0 hard requirements, Tier 1 scorecard, ratchet plan) and
`docs/discovery/agency-web-presence-opportunity.md` (agencies' broken IA/SEO/trust as a
product opportunity — site report card from crawl health data, hosted canonical pages;
discovery only, no build commitment).

## Then: M3

Goal: **validation harness** (E1-3/E1-10 tooling): execute a recipe on a sample of pages,
independently LLM-extract the same pages via `AiService.completeStructured` into the tour
schema, compare field-by-field, score against the gate (price/date ≥95%, others ≥85%),
and persist the labeled sample as the site's regression set (`SiteSampleEntity`, engine
doc §7). The three M2 recipes + live pilot sites are the test bed; `run-recipe.ts`
already produces the recipe-side extraction to compare against.

---

## Updating this file

Keep this section current as work lands: flip a milestone to ✅, move the "Next" section
forward, and append any new gotcha that would cost a fresh agent time to rediscover. Keep
it terse — this is a status pointer, not a design doc (that's `docs/engine/e1-extraction-engine.md`)
and not a backlog (that's `docs/product/mvp-plan-b2b-platform.md`).
