# E1 state — tour engine and website extraction

Current status for work that changes crawling, extraction, structured tours, or recipe
validation. Read the root and backend `AGENTS.md` files first; open the engine document
named by the specific task rather than reading every E1 document.

## Snapshot

The V1 tour engine is built. Hand-authored recipes for three pilot sites run through the
generic HTTP executor into agency-owned tours and hotel-option variants. Validation,
recipe authoring, the agency-first crawl monitor and changes-only tour history are built.
The approved launch direction makes generic HTTP pipeline correctness, run recovery and
freshness the hardening work; it does not require direct Instagram access. Shared HTTP
pipeline correctness (E1-14) is built and proven against a synthetic Iranian/foreign
reference corpus. That corpus is not evidence of any live source's accuracy. Run safety
and recovery (E1-15) and observation freshness (E1-16) are built and were exercised
against local Postgres/Redis and loopback fixtures, not production.

| Milestone | Status | Outcome |
|---|---|---|
| M0–M2 | ✅ | Foundation, tour store, Recipe DSL/executor, three live pilot recipes |
| M2.5 | ✅ | Hotel-option variants, price ranges, product/SKU fingerprints |
| M3 | ✅ | Validation, accuracy gates, stored samples, zero-AI regression replay |
| E1-13 | built | Agency-first crawl health, run/volume history and changes-only per-tour history |
| E1-14 | built | Shared HTTP fetch/redirect, amount/date, traversal-health and provider-to-sink correctness, proven on the reference corpus; live sources unverified |
| E1-15 | built | One live run per target, occurrence claims, stable queue ids, leased/fenced workers, minute reconciliation; needs the rollout step below |
| E1-16 | built | Frozen schedule-derived deadlines, monitor overdue attention, one admin alert per overdue episode, "Confirm with agency" on stale/unknown crawled facts |
| M4 | parked | AI recipe generation |
| M5 | parked | Automated drift detection and scoped repair |
| M6 | parked | Browser engine for JS-rendered sites |

The task queue owns order/dependencies. AI generation, automatic repair and browser-only
source expansion remain parked while the first HTTP-compatible agency cohort is verified.

### Namad hotel pilot

The Hotels dashboard can now fetch Namad directly and apply eligible rows. After
seeding Iran's GeoNames catalog in local development on 2026-12-04, a filtered
Bandar Abbas run automatically applied all 11 hotels. The next live run resolved
all 11 codes to the same hotel IDs. Source or catalog ambiguity remains reviewable.
See [Namad imports](engine/tour-variants-and-pricing.md#namad-imports).

On 2026-12-04 the unrestricted Bandar Abbas hotel list returned 11 rows with
distinct establishment codes and row IDs. All 11 were reviewed, imported into local
development and matched to Bandar Abbas in Hormozgan. Nine list values were
`0,0` and two were blank, so all 11 hotels were recorded with verified cities
and no property pin. The offline Geofabrik Iran extract dated 2026-12-03
produced 12 candidate objects across nine of the hotels, including seven
building footprints. The candidate comparison found no public phone, website
or street match, and no OSM pin was applied. A second independent Namad list fetch
resolved all 11 codes to the same Monno IDs. The local agency tours for the
pilot destinations were test data, so there is no agency name-overlap measure.

The Bandar Abbas source check also reproduced these four code and row-ID
pairs in the unrestricted, name-specific and corresponding star-filtered
lists. The detail endpoint returned HTTP 204 for all four. Their lists supplied
names and addresses, and had no registered locality, type, degree or activity
details. The numbers below are stars from the list.

| Published name | Establishment code | List row ID | Stars |
|---|---|---|---|
| هما | `11293970247814` | `9077` | 5 |
| هرمز | `11293960265031` | `9047` | 5 |
| استاتیس | `11294000117837` | `24331` | 4 |
| وزرا | `11294010132670` | `30786` | 4 |

The Kish free-zone locality (`34`, child `1370`) returned an empty unrestricted
hotel list and made zero catalog changes. Individual star filters, hotel
apartments, boutique hotels and the Dariush and Toranj title queries also
returned zero. Kish coverage remains unknown. A reviewed locality mapping
was replayed offline. Kish is the first production batch once a real nonempty
snapshot is available for loading and coverage measurement. See the
[admin import contract](engine/tour-variants-and-pricing.md#namad-imports).

## Implemented contract

- `apps/core-api/src/extraction/` owns the runtime-validated recipe schema, transforms,
  generic executor, versioned recipes, validation, and regression replay. Recipes are data;
  domain writes happen in the sink.
- `apps/core-api/src/tour/` owns tours, variants, pricing, fingerprints, destination
  resolution, visibility, agency-scoped APIs, and media storage.
- The channel owns tour **content** (fields, variants, photos). The agency always owns
  capacity, on each date and each variant; the tour stores none. Once `soldOutConfirmedAt`
  is set, extraction must not overwrite that flag.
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
- The sink links a crawled hotel option to the shared catalog only on a trusted city and
  one exact approved name or reviewed alias; unlinked options record a reason for the
  admin review list ([Crawl matching](engine/tour-variants-and-pricing.md#crawl-matching)).
  Options already stored gain a reason only on their next crawl.
- Destination text remains as provenance. The sink may also resolve a city/country through
  the GeoNames alias index; ambiguous or unmatched values remain nullable and surface as
  `destination.resolution` health.
- Public visibility is defined once in `tour.visibility.ts`: active agency, source-present
  tour (`active` or `candidate_removed`), and not departed. A tour with departure rows needs
  one active departure today or later; a tour without rows needs its own date to be unknown
  or not past ([Departures](engine/tour-variants-and-pricing.md#11-departures)). Keep the
  query and per-tour predicate aligned.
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

Those recorded destination failures are recipe defects; some stored destination text
may still be wrong. Correct and revalidate a source before reusing its text for a later
destination backfill. This remains source-specific maintenance, outside E1-14.
Separately, the comparator reuses shared amount/date transforms, so it cannot independently
prove those transforms correct. The transform and reference-corpus specs assert reviewed
literals instead.

Re-validating the pilot recipes after E1-14 may move their scores. Price text that used to
be concatenated into a number now comes out unknown: ranges, scale words such as
`هزار تومان`, and several numbers in one element. Treat such a drop as the source text
needing a narrower selector or regex, not as an executor regression.

On 2026-12-04 a 12-page local development crawl using `namigasht.recipe.json`
stored 11 tours and 350 named hotel options. All 11 tours had unresolved cities
in the local catalog. To exercise a successful match, use a verified city and an
approved hotel with a matching name or reviewed alias.

A separate local development crawl of the cards listed on `/tours/domestic`
stored 8 tours and 71 named hotel options. Six tours resolved to catalog cities
in Shiraz, Qeshm, Mashhad and Chabahar. The two Kish tours had ambiguous city
resolution.

## Next E1 work

Multiple departures are built; `namigasht.recipe.json` reads them. A deployed environment
gets them only after that recipe version is published (`POST /extraction/recipes`, then
activate) and the target is crawled again. The version published in local development
has not been through the validation gate.

Bookings choose a departure date and count seats per date (`partner-sales.md` §Bookings).
Release this together with the departures recipe for any bookable multi-date tour.

Before deploying `Migration20261212184425` (capacity moves to the date), count the tours,
dates and options marked sold out in production and compare afterwards. A full tour marks
all its dates, so no mark may be lost.

The validation surface in `apps/pwa/src/app/[locale]/dashboard/crawler/` is built (gate
status and per-field accuracy, the validate action with its `VALIDATING → DRAFT/REJECTED`
refresh, zero-AI regression, and the stored sample view), and since 2026-08-17 recipes are
also **authored** there: `RecipesModal` writes a new version from an existing one, as a
draft, with activation left as its own action. A real agency's *first* recipe is supplied
during website review instead (`e4-agency-shell.md` §2.9).

E1-13's monitor/history scope has landed. `agency/agency.crawl-monitor.service.ts` and
its DTO derivations produce one structural health verdict per configured agency from
persisted job health (`e1-extraction-engine.md` §5, "Reading the same evidence as an
operator verdict"), and the crawler dashboard's `Monitoring` tab plus
`/dashboard/crawler/agencies/[agencyId]` render the ranked queue, the volume trend and
the run timeline. The changes-only per-tour timeline has landed on top of it:
`TourChangeEntity` records one row per meaningful sink outcome, and the agency detail's
`Tour changes` tab groups them by run and expands one tour into its history
(`e1-extraction-engine.md` §4, "Per-tour change history"). History starts at that
feature, so runs before it say so rather than reporting nothing changed — expect the tab
to stay empty until the next crawl of a target. This does not restore the removed
system-resource dashboard or revive M5 auto-repair.

The shared HTTP pipeline (E1-14) and run safety/recovery (E1-15) slices are done; their
contracts and limits are in engine §Existing HTTP pipeline correctness and §Scheduled-run
ownership and recovery. Deploying E1-15 is a rollout step, not a code change: stop old
crawl workers, then run migration `Migration20261109050132` with the new workers. Leaseless
in-flight runs are then recorded as `legacy_unknown`. A source whose crawl needs more than
two hours must be profiled before it is scheduled.

Observation freshness (E1-16) is done; its contract is in engine §Source coverage and tour
freshness. On deployment, each enabled source gets its first deadline from its newest
stored complete run, and each crawled tour from its own `sourceSeenAt`. Tours last seen
before the latest expected refreshes therefore show "Confirm with agency" until their
source is read again. A source whose schedule is paused or absent reports unknown
freshness and raises no alert. No E1 launch-hardening hand-off remains queued.

The durable policies are in engine §Launch reliability contracts. Per-observation
history, retention expansion and resource dashboards remain deferred until a pilot shows
the existing evidence insufficient. M4/M5/M6 are later capabilities driven by measured
source-onboarding or maintenance needs, not prerequisites for the no-Instagram launch.

## Gotchas worth carrying

- Detect currency from the same price text at tour and variant level. Pilot sites mix
  Toman with USD/EUR/AED; a constant currency silently corrupts data.
- Some prices are two amounts paid together (`990 دلار + 149,900,000 تومان`). Read the
  `+` part as `priceAddOnAmount`/`priceAddOnCurrency`; a recipe without those fields
  stores only the first amount. A stored recipe version must be re-authored to gain them
  (`engine/tour-variants-and-pricing.md` §9).
- Prefer the most specific capacity signal. Generic “available” badges can coexist with a
  sold-out banner.
- A human capacity confirmation permanently outranks later crawls. Check
  `soldOutConfirmedAt` before treating unchanged capacity as an extraction bug.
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
