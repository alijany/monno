# Project State

Living status file for AI agents continuing this work. Read this first, then the doc it
points you to for the task at hand — don't re-derive architecture decisions already made.

**Read order for a new session:**
1. This file (current status, what's next).
2. `CLAUDE.md` (repo conventions — lint is the verification loop, not build/test).
3. `docs/product/project-overview.md` + `docs/product/mvp-plan-b2b-platform.md` (product
   context, backlog IDs like E1-9).
4. `docs/engine/e1-extraction-engine.md` (the E1 architecture + M0–M6 milestone plan this
   state file tracks). For the variants revision specifically:
   `docs/engine/tour-variants-and-pricing.md`.

---

## Where we are

Executing the E1 (تور engine / website extraction) plan from
`docs/engine/e1-extraction-engine.md`. **M0, M1, M2 and M2.5 are done. M3 is next.**

| Milestone | Status | What it is |
|---|---|---|
| M0 | ✅ done | Boilerplate adjustments the rest of the plan needs |
| M1 | ✅ done | Tour + agency modules (schema, sink, read API, manual entry) |
| M2 | ✅ done | Recipe DSL v1 + executor (http engine); hand-written recipes proven on 3 real pilot sites |
| M2.5 | ✅ done | Tour variants (SKU) data-model revision — flat price → price range + `TourVariantEntity` |
| M3 | ⬅ next | Validation harness (LLM ground-truth comparison, accuracy gate, regression-set storage) |
| M4 | not started | AI recipe generation (analysis agent → draft → M3 validation → human approval) |
| M5 | not started | Drift + repair loop (health reports → failure records → scoped repair) |
| M6 | not started | Browser-engine (Camoufox) recipes for JS-rendered sites |

Backlog mapping (`docs/product/mvp-plan-b2b-platform.md`): M1→E1-1, M2→E1-9, M3→E1-3/E1-10,
M4→E1-10, M5→E1-11, M6→E1-12. M2.5 has no backlog ID — a mid-plan correction discovered
during M2's gate review.

**Sequencing constraints (don't skip):**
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
- **TLS/networking:** namigasht's cert chain is missing the intermediate (browsers
  auto-fetch it; `curl`/`wget`/Node don't) — the recipe's `http.insecureTls` already
  handles this identically to `curl -k`; it is not a live blocker. Outside the devcontainer
  a plain fetch may 403 (anti-bot on request fingerprint, not a network block). All 3 sites
  rate-limit bursts — always crawl through the recipe's own `politeness.crawlDelayMs`,
  never hand-loop requests against these sites without a delay.

---

## Next: M3 — validation harness

Goal (E1-3/E1-10): execute a recipe on a sample of pages, independently LLM-extract the
same pages via `AiService.completeStructured` into the tour schema (**including
`variants[]`, per M2.5**), compare field-by-field, score against the gate (price/date
≥95%, others ≥85%), and persist the labeled sample as the site's regression set
(`SiteSampleEntity`, engine doc §7). The three M2/M2.5 recipes + live pilot sites are the
test bed; `run-recipe.ts` already produces the recipe-side extraction to compare against.

Two companion discovery docs (not on the milestone path — read only if touching onboarding
or product strategy): `docs/discovery/agency-site-standards.md` (tiered acceptance bar for
agency websites) and `docs/discovery/agency-web-presence-opportunity.md` (agencies' broken
IA/SEO/trust as a product opportunity).

---

## Updating this file

Keep this section current as work lands: flip a milestone to ✅, move "Next" forward, and
append any new gotcha that would cost a fresh agent time to rediscover. Keep it terse —
this is a status pointer, not a design doc (that's `docs/engine/e1-extraction-engine.md`)
and not a backlog (that's `docs/product/mvp-plan-b2b-platform.md`). Once a milestone's gate
is closed and verified, collapse its narrative evidence log down to decisions + file
pointers + gotchas — the proof trail did its job; a continuing agent needs the destination,
not the journey.
