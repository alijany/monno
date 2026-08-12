# E1 State — Tour Engine / Website Extraction

Living status file for AI agents continuing E1 work. Read this first, then the doc it
points you to for the task at hand — don't re-derive architecture decisions already made.
State files are per-epic: E2 (engagement agent) is tracked in `docs/e2-state.md`.

**Read order for a new session:**
1. This file (current status, what's next).
2. `AGENTS.md` (repo conventions — lint is the verification loop, not build/test).
3. `docs/product/overview.md` + `docs/product/mvp.md` (product
   context, backlog IDs like E1-9).
4. `docs/engine/e1-extraction-engine.md` (the E1 architecture + M0–M6 milestone plan this
   state file tracks). For the variants revision specifically:
   `docs/engine/tour-variants-and-pricing.md`.

---

## Where we are

Executing the E1 (تور engine / website extraction) plan from
`docs/engine/e1-extraction-engine.md`. **M0, M1, M2, M2.5 and M3 are done.**

**MVP descope decision (2026-07-17): M4, M5 and M6 are cut from the MVP.** E1 ships with
hand-authored recipes validated through the M3 harness. The one remaining build item to
close E1 is the **validation frontend** (surface `recipe.validation` in the dashboard —
see "Next" below). After that lands, E1 is wrapped and work moves to E2
(`docs/e2-state.md`).

| Milestone | Status | What it is |
|---|---|---|
| M0 | ✅ done | Boilerplate adjustments the rest of the plan needs |
| M1 | ✅ done | Tour + agency modules (schema, sink, read API, manual entry) |
| M2 | ✅ done | Recipe DSL v1 + executor (http engine); hand-written recipes proven on 3 real pilot sites |
| M2.5 | ✅ done | Tour variants (SKU) data-model revision — flat price → price range + `TourVariantEntity` |
| M3 | ✅ done | Validation harness (LLM ground-truth comparison, accuracy gate, regression-set storage) |
| M4 | ✂ cut from MVP | AI recipe generation (analysis agent → draft → M3 validation → human approval) |
| M5 | ✂ cut from MVP | Drift + repair loop (health reports → failure records → scoped repair) |
| M6 | ✂ cut from MVP | Browser-engine (Camoufox) recipes for JS-rendered sites |

Backlog mapping (`docs/product/mvp.md`): M1→E1-1, M2→E1-9, M3→E1-3/E1-10,
M4→E1-10, M5→E1-11, M6→E1-12. M2.5 has no backlog ID — a mid-plan correction discovered
during M2's gate review. The descope defers E1-10's *generator* half (validation gate is
live), E1-11's *automated* repair, and E1-12.

**What the descope means in practice (accepted trade-offs, don't rediscover):**
- Onboarding a new site = hand-write a recipe (the 3 pilot recipes in `recipes/` are the
  reference examples) → validate via the M3 harness → human activates. Fine at MVP scale
  (3–5 founder agencies per phase 1 of the MVP plan).
- No automated drift repair: crawl-health failure records and `runRegression()` exist, but
  nothing queues repairs — an operator watches health/validation reports and fixes recipes
  by hand. The validation frontend is what makes that watchable.
- No browser engine: JS-rendered agency sites can't be onboarded — pick pilot agencies
  with static/SSR sites (all 3 current pilots are).
- ~~**A self-registered agency cannot reach the crawler**~~ (found 2026-08-05) — **closed
  2026-08-06** by E4-8/E4-9 plus the wizard's linking mode (`e4-agency-shell.md` §2.4).
  The "add target" wizard now has two modes: *آژانس ثبت‌شده* attaches a target to a
  self-registered agency's **existing** website channel, and *آژانس آزمایشی* keeps the old
  create-everything path for dogfooding. **Consent is read, never created** — an agency
  that hasn't granted crawl permission is listed but not selectable, because only they can
  grant it from their own panel. The agency then sees last-crawl time and tour count on
  `/dashboard/website`.

**Sequencing constraints (kept for when M4+ is revived):**
- M2 before M4 — hand-author recipes for real sites first (zero AI cost) to prove the DSL
  can express the market's actual site shapes before building a generator around it.
- M2.5 before M3 — the variant/SKU model had to land before M3's ground-truth schema and
  regression sets were built, or they'd bake in the flat one-price model and need redoing.

---

## System state (what exists, by area)

### Agency + crawl foundation (M0/M1)
- `src/agency/` — `AgencyEntity`, `AgencyChannelEntity` (website/telegram/instagram/bot/
  manual, `optIn`+`consentAt`). A website channel links to a `CrawlTargetEntity`.
- `src/crawler/jobs/crawl-health.types.ts` — crawler→AI failure contract: typed failure
  classes (`FETCH_*` never triggers AI repair; `DETECT_FAILED`/`NAV_BROKEN`/`FIELD_MISSING`/
  `FIELD_INVALID`/`VOLUME_ANOMALY` do, each scoped to a recipe rule) + per-field fill-rate
  health, on `CrawlJobEntity.stats.health`.
- `src/ai/ai.service.ts` — `completeStructured<T>()`: JSON-schema response format,
  validate-and-retry, accumulated token/cost. M3 will call this directly.

### Tour schema + pricing (M1 + M2.5)
- `src/tour/tour.entity.ts` — `TourEntity`: nullable extractable fields (explicit unknown,
  never guessed), identity = `(agency, channel, externalId)` + cross-agency `fingerprint`.
  Price is now a **range**: `priceAmount` ("از قیمت", cheapest) + `priceToAmount` (dearest).
  `hotelName`/`hotelStars` are denormalized only when the tour has exactly one hotel option.
- `src/tour/tour-variant.entity.ts` — `TourVariantEntity`, the real sellable SKU (flight +
  hotel option + room basis), one row per option, own price/currency/capacity, `variantKey`
  = normalized `(hotelName, roomBasis)` unique per tour, own `fingerprint`, soft
  `sourceStatus`. Design rationale: `docs/engine/tour-variants-and-pricing.md`.
- `src/tour/tour.fingerprint.ts` — `computeTourFingerprint` (product-level, hotel-agnostic)
  vs. `computeVariantFingerprint` (SKU-level, includes hotel) — the split E1-8 dedup needs.
- `src/tour/tour.variant.helper.ts` — `computeVariantKey`, `applyTourPricing` (shared
  min→max range + single-hotel-denorm rule; used by both the crawl sink and manual entry
  so they can't diverge).
- `src/tour/tour.sink.ts` (`TourSink`) — implements `CrawlResultSink` for the `agency-site`
  siteKey, resolves agency via the channel, **refuses to ingest without recorded opt-in**,
  upserts tours + variants without letting an extraction gap overwrite stored data.
- Admin API `/tours` (list/filter, manual entry incl. `variants[]`, capacity flip); read
  detail embeds ordered variants. `apps/pwa/src/app/dashboard/tours/` — tours list UI.
- **Agency-facing `/tours/me` since 2026-08-09** (E4-4, `docs/engine/e4-agency-shell.md`
  §2.7): the agency's own crawled + manual tours, capacity flip at tour **and** option
  level, manual entry/edit including hotel options and photos — this is what finally
  delivers E1-6 to the agency rather than to an operator. The rule: the channel decides who
  owns *content*; capacity is always the agency's. The projection `MyTour` deliberately
  hides `raw`, `fingerprint`, `externalId` and the destination-resolution fields.
- `TourService.syncVariants` **merges hand-entered options by `variantKey`** instead of
  deleting and rebuilding them (2026-08-10). Rebuilding silently reset every option's
  capacity and changed its id on each edit — a live defect in the admin variant editor.
  It now merges the same way `TourSink.upsertVariants` does; change them together.
- `src/tour/tour.asset.service.ts` — photos an agency uploads for a hand-entered tour
  (2026-08-09), keyed `tours/agency-{id}/{uuid}` in the same object store the publish path
  uses. Crawled tours are refused: all three recipes extract `images`, so the sink owns
  that field for them.
- `src/tour/tour.visibility.ts` — the public-listing rule (agency active + tour present in
  source + not departed) as **both** the query the public listing runs and a per-tour
  predicate the agency panel reports from. Change them together; that is why they share a
  file.

### Recipe DSL + executor (M2, extended M2.5)
- `src/extraction/recipe/recipe.schema.ts` (zod, runtime-validated) +
  `recipe/recipe.types.ts` (hand-authored — kept in sync by hand; zod inference degrades
  under this project's `strictNullChecks: false`). Page-type graph, follow/paginate nav,
  ranked field fallbacks (css/jsonLd/const), ranked identity strategies, fill-rate
  assertions, per-recipe http options, **`variants` repeated-group** (DSL v2, M2.5:
  `{ scope, fields }`, field selectors resolve scope-relative; optional, absent ⇒ v1
  byte-for-byte).
- `src/extraction/transforms/transform.library.ts` — whitelisted pure transforms (the
  sandbox boundary): `trim`, `normalizeDigits`, `toInt`, `parsePrice`,
  `parseDate:jalali|gregorian`, `absoluteUrl`, `mapEnum:capacity`, `detectCurrency`. `null`
  = no confident value, never guessed.
- `src/extraction/executor/recipe-executor.ts` — BFS, visited-set, same-site guard,
  depth/URL/paginate caps, per-field health, typed failure records, `extractVariants`
  (scope-relative, drops no-match nodes, health namespaced `variants.<field>`).
- `src/extraction/recipe/recipe.entity.ts` + service/API at `/extraction/recipes`
  (immutable versions, draft→active flip).
- Pilot recipes (`recipes/*.recipe.json`, each with a `$comment` on the site's quirks):
  **namigasht.com** (custom SSR, `insecureTls`, has a verified `variants` group — see
  gotchas), **tukansafir.com** (WooCommerce, identity = WP post id, v1-only — single-option
  catalog), **mahbantour.com** (custom SSR, identity = its own کد تور, v1-only — hotel
  options are unreliable free-text prose, not structurally extractable).
- Dev harnesses: `tools/run-recipe.ts` (recipe vs. live site, no DB), `tools/seed-pilot.ts`
  (real job through queue→provider→sink).

**Live verification on record:** M2 gate (2026-07-12) — 66 tours across all 3 pilots
end-to-end through the real queue, re-crawl upserts clean, fingerprints computed. M2.5 gate
(2026-07-13) — namigasht re-crawled with the variants group: 197 variant SKU rows at 100%
fill, correct price ranges, idempotent re-crawl upsert; tukansafir re-crawled to confirm
zero variant rows / v1 behavior unaffected. Both gates fully closed; no re-verification
needed before starting M3. **mahbantour is also now seeded** (53 tours, same as the other
two pilots) — all 3 pilot sites are live in the DB and visible in both dashboards.

### Dashboard (M2.5 follow-up, 2026-07-13)
- `apps/pwa/.../dashboard/tours/` — list shows the price *range* ("از X تا Y"), and a
  multi-variant tour's hotel cell becomes a "N گزینه هتل" toggle expanding a per-SKU table
  (hotel/room/price/capacity). Create-tour modal supports adding hotel-option rows
  (mirrors backend `variants[]` — price/hotel fields auto-derive when rows are present).
  Backend: `TourService.list()` now populates `variants` (was detail-only before).
- `apps/pwa/.../dashboard/crawler/` — new "سایت هدف آزمایشی" wizard
  (`crawler.component.add-target-modal.tsx`) registers a crawl target + a pilot agency +
  an opted-in website channel linked to it, and optionally validates+activates a pasted
  recipe — the dashboard equivalent of `tools/seed-pilot.ts`, so a new site can be test-
  crawled without the CLI. Backend: `CreateAgencyChannelDto` gained `crawlTargetId` so the
  channel↔target link can be set at creation instead of requiring a follow-up PATCH.
- **Editing variants** (2026-07-13, same day follow-up): `UpdateTourDto` gained
  `variants?: TourVariantDto[]` — **full-replace** semantics (existing rows not included
  are deleted; omit the key to leave variants untouched, send `[]` to clear). New
  `POST /tours/:id/variants/:variantId/capacity` for the per-option "این آپشن پر شد" flip
  (`TourService.setVariantCapacity`). Frontend: the variants expand panel (now shown for
  single-variant tours too, not just multi) gets a capacity-flip button per row and a
  "ویرایش گزینه‌های هتل" mode (`tours.component.variant-editor.tsx`) that submits the whole
  variant set back via `useUpdateTour`. There is still no per-variant PATCH — editing one
  hotel resends every row; fine at manual-entry scale, revisit if that stops being true.
- **Verification depth:** `pnpm lint` (type-check + eslint) clean on both apps. Backend
  paths exercised directly against the live devcontainer DB, including the variant edit
  flow end-to-end (capacity flip, full-replace shrink/grow, single-variant hotel
  denormalization, clear-to-zero) on a real namigasht tour — then **restored via re-crawl**
  since the smoke test overwrote real pilot data. The React components themselves have
  **not** been visually verified in a browser (no running dev server / browser in this
  session) — do that before considering the dashboard work done.

### Validation harness (M3)
- `src/extraction/validation/` — the E1-3 gate made runnable per site:
  - `ground-truth.schema.ts` — the LLM labeling contract. Prices/dates are labeled as
    **raw text verbatim**; normalization to comparable form runs through the *same*
    transform library as the executor, so a match means "recipe located the same fact",
    and LLM calendar/number math can't contaminate the ground truth. Multi-departure
    pages label the first/earliest date (matches the recipe's first-`.date-card` rule).
  - `html-trim.helper.ts` — LLM input: body minus scripts/styles/attribute noise, keeps
    ld+json + `data-*`/href/src/alt/title, 80k-char cap (namigasht ~200k → ~44k chars).
  - `validation.comparator.ts` — per-field tallies (match/bothNull/recipeOnly/llmOnly/
    uncomparable), gate = /price|date/i ≥0.95 else ≥0.85. Dates compared semantically
    (both sides parsed jalali-then-gregorian — raw formats differ per surface, e.g.
    namigasht attr `1405-04-23` vs rendered `1405/04/23`). Variants paired by hotel
    name; pairing rate scored as `variants._presence`. `images` has no mapping → listed
    in `skippedFields`, never gated.
  - `validation.service.ts` — sampling crawl (default 12 samples/60 fetches, recipe
    politeness honored) with HTML kept per page → label (`completeStructured`, transport
    retried ×3) → score → upsert `SiteSampleEntity` per (target,url) with snapshot in S3
    (`extraction-samples/<targetId>/`) → meta onto `recipe.validation` + status flip.
    Status: only DRAFT/VALIDATING recipes flip (pass→DRAFT, fail→REJECTED); ACTIVE ones
    just get the report — demoting a live recipe is a human decision.
    `runRegression()` replays a recipe against the stored snapshots (entrypoints
    swapped, in-memory fetcher, zero AI cost) and rescores vs stored labels — the M5
    pre-activation check.
  - Queue: `validate-recipe` job on `extraction-ai` (`validation.processor.ts`). API:
    `POST /extraction/recipes/:id/validate` (queued), `POST :id/regression` (sync),
    `GET :id/samples`. CLI: `tools/validate-recipe.ts <recipeId> [n] [maxUrls] [model]`
    and `... regression <recipeId>`.
  - Model: `EXTRACTION_VALIDATION_MODEL` env (set to `anthropic/claude-sonnet-4.5`;
    falls back to `OPENROUTER_DEFAULT_MODEL`). Cost ≈ $0.08–0.10/page (~28k input
    tokens); usage logged to `AiUsageEntity` as type `validation`, refId `recipe:<id>`.

**M3 gate verification (2026-07-14, all live with real LLM calls):**
- namigasht v3 (recipe 5): **gate PASSED** — 8 samples, variants 156/156 on every field,
  `variants._presence` 0.994, all price/date fields 1.0.
- tukansafir (recipe 3): gate FAILED on `destination` — real defect, the recipe's rule
  falls back to a category term ("خارجی") on multi-city tours.
- mahbantour (recipe 4): gate FAILED on `destination` 0.375 — real defect: the jsonLd
  breadcrumb category is sometimes flat-out wrong (کشمیر and کنیا tours categorized
  "عمان") or coarser than the page (بالی→"اندونزی", زنگبار→"تانزانیا"). Everything else
  1.0 incl. capacityStatus and both dates.
- Queue path proven end-to-end (draft → validating → REJECTED by gate); regression
  replay proven (8/8 namigasht snapshots from S3, identical scores, zero live fetches).

---

## Gotchas a fresh agent should know

- **Currency must never be `const`, at either granularity.** Agency sites routinely price a
  minority of tours/variants in USD/EUR/AED next to a majority in تومان (namigasht: ~10-15%
  of tours, and this now confirmed extends to individual hotel *variants* — e.g. a whole
  Antalya tour's hotel options priced $200–$4,106). Always `detectCurrency` off the same
  text as the price, never assume the dominant currency.
- **Capacity badges can lie.** mahbantour's `.ribbon` "موجود" stayed on a page whose own
  `.expired-tour` banner said otherwise; a third status "محدود (N نفر مانده)" (limited but
  bookable) exists beyond available/filled. Check the more specific/authoritative signal
  first, generic badges second.
- **A human's capacity beats extraction, permanently — at both levels** (2026-08-09 for the
  tour, 2026-08-10 for each variant, with E4-4). The sink used to overwrite `capacityStatus`
  on every crawl, so a «پر شد» was silently reverted on the next run — and mahbantour's
  recipe really does extract capacity, so this was live, not theoretical. `applyChanges`
  and `assignVariant` now skip `capacityStatus` whenever `capacityConfirmedAt` is set;
  `TourVariantEntity` gained that column in `Migration20260810041721`. Consequence for
  recipe work: **once a human touches a tour's or an option's capacity, no recipe change
  will move it again** — don't debug an "unresponsive" capacity extraction without checking
  that column first. The rule in one line: the channel decides who owns a tour's *content*;
  capacity is always the agency's (`docs/engine/e4-agency-shell.md` §2.7).
- **Prefer structured data over title-regex when both exist** (tukansafir: a `مدت اقامت`
  product attribute beat 58%-fill title-regex for `nights`).
- **Don't assume JS-only rendering — check the detail page harder first.** mahbantour's
  dates looked listing-only/JS-rendered but had a static "سفر در یک نگاه" table on `/tour/`
  pages (absent on `/nature-tour/`).
- **Multi-hotel tours are variants (M2.5), not a single flattened row.** namigasht exposes
  them structurally (verified: `#hotels-list li.hotel`, `.hotel__title` + several
  `.hotel__price` occupancy blocks); the DSL variant group prices each hotel at its first
  block (دو تخته/double — the market "از قیمت" basis), the other occupancy prices (single/
  child) are kept in variant `raw` but not modeled as rows yet (DSL v3 candidate). Stars
  sometimes render as an icon *count* with no numeric attribute — left unfilled rather than
  guessed. mahbantour's hotel options are still prose-only and NOT extractable — leave v1.
- **Empty category pages legitimately fail `detect`** (mahbantour has ~9 empty tags) — M5's
  escalation policy must treat "minority of pages of a type" differently from "all pages of
  a type" or empty categories will queue false repairs.
- **Pagination is unproven against a real paginating site** — none of the 3 pilots actually
  paginates (menus/`?per_page` instead); the DSL/executor support next-link pagination but
  it's never been exercised live.
- **Fields that exist only on listing cards aren't expressible in DSL v1/v2** (items emit
  from detail pages only) — but confirm true JS-only rendering before writing a field off.
- **`destination` recipes are the weak spot the M3 harness exposed** (see gate results
  above): tukansafir and mahbantour need a destination-rule revision (likely title-first
  ranked rules) and a re-validation before they can pass E1-3 — these are recipe defects,
  not comparator bugs; the wrong values are sitting in the tour table today (e.g. کشمیر
  tour stored with destination "عمان").
- **OpenRouter transport flakes under keep-alive**: a socket can die mid-request
  ("terminated"/"other side closed"). The validation service retries transport failures
  per page (×3, backoff); the SDK may additionally emit a *duplicate* stray rejection
  outside the awaited path — the CLI absorbs it via an `unhandledRejection` handler, but
  be aware of it before assuming a run crashed on the awaited error.
- **TLS/networking:** namigasht's cert chain is missing the intermediate (browsers
  auto-fetch it; `curl`/`wget`/Node don't) — the recipe's `http.insecureTls` already
  handles this identically to `curl -k`; it is not a live blocker. Outside the devcontainer
  a plain fetch may 403 (anti-bot on request fingerprint, not a network block). All 3 sites
  rate-limit bursts — always crawl through the recipe's own `politeness.crawlDelayMs`,
  never hand-loop requests against these sites without a delay.

---

## Next: validation frontend (last E1 item)

Surface `recipe.validation` in the dashboard crawler domain (engine doc §9.6) — this is
the operator's window into recipe health now that M5 automation is descoped:
- Gate badge per recipe (passed/failed/never validated) + per-field accuracy table from
  `recipe.validation` (already returned by the recipes API).
- "Validate" button → `POST /extraction/recipes/:id/validate` (queued job; the UI should
  reflect the VALIDATING → DRAFT/REJECTED status flip).
- "Regression" button → `POST /extraction/recipes/:id/regression` (sync, zero AI cost).
- Samples view → `GET /extraction/recipes/:id/samples`.
All endpoints exist and are live-proven (M3 gate) — this is pwa work only, in
`apps/pwa/src/app/dashboard/crawler/` per the domain conventions (SWR helpers, `DataView`).

Known open defect (not a blocker for wrapping E1, but the data is wrong in the DB today):
`destination` rules in the tukansafir/mahbantour recipes fall back to bad category values
(see gotchas). Fixing them is a natural first use of the validation UI once it lands
(edit recipe → validate → activate).

**Post-MVP backlog (revive in this order):** M4 (AI recipe generation — the three pilot
recipes become the generator prompt's reference examples, engine doc §6.1), M5 (drift +
scoped repair), M6 (browser engine for JS-rendered sites).

Two companion discovery docs (not on the milestone path — read only if touching onboarding
or product strategy): `docs/discovery/agency-site-standards.md` (tiered acceptance bar for
agency websites) and `docs/discovery/agency-web-presence-opportunity.md` (agencies' broken
IA/SEO/trust as a product opportunity).

---

## Updating this file

Keep this section current as work lands: flip a milestone to ✅, move "Next" forward, and
append any new gotcha that would cost a fresh agent time to rediscover. Keep it terse —
this is a status pointer, not a design doc (that's `docs/engine/e1-extraction-engine.md`)
and not a backlog (that's `docs/product/mvp.md`). Once a milestone's gate
is closed and verified, collapse its narrative evidence log down to decisions + file
pointers + gotchas — the proof trail did its job; a continuing agent needs the destination,
not the journey.
