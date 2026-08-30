# E1 state — tour engine and website extraction

Current status for work that changes crawling, extraction, structured tours, or recipe
validation. Read the root and backend `AGENTS.md` files first; open the engine document
named by the specific task rather than reading every E1 document.

## Snapshot

E1 is complete for V1. Hand-authored recipes for three pilot sites run through the generic
HTTP executor into agency-owned tours and hotel-option variants. The M3 validation harness
compares recipes with LLM-labelled source pages and stores regression samples.

| Milestone | Status | Outcome |
|---|---|---|
| M0–M2 | ✅ | Foundation, tour store, Recipe DSL/executor, three live pilot recipes |
| M2.5 | ✅ | Hotel-option variants, price ranges, product/SKU fingerprints |
| M3 | ✅ | Validation, accuracy gates, stored samples, zero-AI regression replay |
| M4 | parked | AI recipe generation |
| M5 | parked | Automated drift detection and scoped repair |
| M6 | parked | Browser engine for JS-rendered sites |

The remaining E1 UI item is the validation frontend described below. It is not on the
current UX/localization pass unless explicitly selected.

## Implemented contract

- `apps/core-api/src/extraction/` owns the runtime-validated recipe schema, transforms,
  generic executor, versioned recipes, validation, and regression replay. Recipes are data;
  domain writes happen in the sink.
- `apps/core-api/src/tour/` owns tours, variants, pricing, fingerprints, destination
  resolution, visibility, agency-scoped APIs, and media storage.
- The channel owns tour **content** (fields, variants, photos). The agency always owns
  capacity at both tour and variant level. Once `capacityConfirmedAt` is set, extraction
  must not overwrite it.
- Extraction gaps never erase previously known values. Unknown data stays explicit and is
  reported through crawl field health.
- Safe source removal is implemented, not parked: the provider reports whether a run's
  traversal was complete, and only a complete run may retire an unseen tour —
  `active` → `candidate_removed` (still public) → `removed` after a second consecutive
  complete miss, with reactivation on the next sighting. M5 remains parked; it would add
  automated repair on top of this signal, not the signal itself.
- Crawled images are mirrored into our object store. Exact source URLs reuse without a
  request; renamed identical bytes reuse by per-tour SHA-256. A mirror failure preserves
  the previous gallery and reports `images.mirror` health.
- Destination text remains as provenance. The sink may also resolve a city/country through
  the GeoNames alias index; ambiguous or unmatched values remain nullable and surface as
  `destination.resolution` health.
- Public visibility is defined once in `tour.visibility.ts`: active agency, source-present
  tour (`active` or `candidate_removed`), and departure not in the past. Keep the query and
  per-tour predicate aligned.
- Agency-facing `GET /tours/me` exposes crawled and manual tours without internal raw,
  fingerprint, external-id, or resolution fields. Crawled rows also carry a bounded
  `sourcePresence` (`seen` / `missing_once` / `removed`). Crawled content is read-only; manual
  tours support editing, hotel options, and up to six owned photos.

Durable design lives in:

- `engine/e1-extraction-engine.md` — recipe/executor/sink architecture.
- `engine/tour-variants-and-pricing.md` — variants, price ranges, identities.
- `engine/locations.md` and `engine/tour-destination-resolution.md` — GeoNames and sink
  resolution.
- `engine/e4-agency-shell.md` §2.7 — agency/content ownership and own-tour behavior.

## Validation state

The M3 path is live: `POST /extraction/recipes/:id/validate`, synchronous regression at
`POST /extraction/recipes/:id/regression`, stored samples at
`GET /extraction/recipes/:id/samples`, and the corresponding CLI tools.

Pilot result that still affects work:

| Recipe | Result | Action |
|---|---|---|
| namigasht | Passed, including variants | Reference recipe |
| tukansafir | Failed destination | Replace category fallback, then validate |
| mahbantour | Failed destination | Replace misleading breadcrumb category, then validate |

Those failures are recipe defects, not comparator defects, and some stored destination
text is wrong today. Fix recipes before running the destination backfill so the backfill
does not need to be repeated.

## Next E1 work

The validation surface in `apps/pwa/src/app/[locale]/dashboard/crawler/` is built (gate
status and per-field accuracy, the validate action with its `VALIDATING → DRAFT/REJECTED`
refresh, zero-AI regression, and the stored sample view), and since 2026-08-17 recipes are
also **authored** there: `RecipesModal` writes a new version from an existing one, as a
draft, with activation left as its own action. A real agency's *first* recipe is supplied
during website review instead (`e4-agency-shell.md` §2.9).

E1-13 operational observability hardening is under way. The agency-first crawl monitor
has landed: `crawler/monitoring/*` derives one health verdict per configured agency from
the persisted job health (`e1-extraction-engine.md` §5, "Reading the same evidence as an
operator verdict"), and the crawler dashboard's `Monitoring` tab plus
`/dashboard/crawler/agencies/[agencyId]` render the ranked queue, the volume trend and
the run timeline. The changes-only per-tour timeline has landed on top of it:
`TourChangeEntity` records one row per meaningful sink outcome, and the agency detail's
`Tour changes` tab groups them by run and expands one tour into its history
(`e1-extraction-engine.md` §4, "Per-tour change history"). History starts at that
feature, so runs before it say so rather than reporting nothing changed — expect the tab
to stay empty until the next crawl of a target. This does not restore the removed
system-resource dashboard or revive M5 auto-repair.

The next observability question is whether operators need per-observation history or
retention controls; do not build either before a pilot investigation shows the
changes-only stream is insufficient.

The next recipe-content correction remains to repair and revalidate the two destination
rules above — now doable end to end in the dashboard, without the CLI harnesses.

Post-V1, revive M4 → M5 → M6 in that order. The existing pilot recipes are M4's examples;
M5 builds on stored regression samples and crawl health; M6 is only for sites the HTTP
engine cannot represent.

## Gotchas worth carrying

- Detect currency from the same price text at tour and variant level. Pilot sites mix
  Toman with USD/EUR/AED; a constant currency silently corrupts data.
- Prefer the most specific capacity signal. Generic “available” badges can coexist with a
  sold-out banner.
- A human capacity confirmation permanently outranks later crawls. Check
  `capacityConfirmedAt` before treating unchanged capacity as an extraction bug.
- Multi-hotel tours are variants. Do not flatten them into one tour or infer structured
  variants from unreliable prose.
- The executor emits items from detail pages; listing-only fields are not expressible in
  the current DSL.
- Pagination is implemented but not proven against a genuinely paginating pilot site.
- Empty category pages can legitimately fail detection; do not interpret a minority of
  empty pages as whole-recipe drift.
- The first crawl after image mirroring can be slow because it downloads photos
  sequentially. Exact-source recrawls cost zero network; inspect `images.mirror` health
  before diagnosing recipe drift.
- Pilot sites rate-limit bursts. Use each recipe's crawl delay. Namigasht also requires its
  existing `http.insecureTls` setting because its certificate chain is incomplete.
- `S3_DOMAIN` must be publicly reachable for browser and Meta consumers. The development
  `http://localhost/minio` value is not reachable from containers or external clients.

Keep this file limited to current status, next work, and cross-cutting traps. Put changed
architecture in the relevant engine file and changed scope in `product/mvp.md`.
