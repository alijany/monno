# E1 Extraction Engine — Architecture & Phase 1 Plan

Scope: backlog items E1-1 (tour schema), E1-3 (LLM extraction + accuracy gates), E1-8
(dedup readiness), and the website-channel items **E1-9…E1-12** (deterministic recipe
execution, AI generation + validation gate, drift + repair, browser engine) that were
added to `docs/product/mvp.md` on the basis of this design. Companion to
that backlog and to `docs/crawler/` (the generic engine this design builds on).

> **Product note.** Phase 1 runs **website-first**: the discovery doc
> (`docs/archive/mvp-discovery.md`, supply layer) sanctions opt-in scraping of *Telegram, website,
> or social pages*, and the backlog now carries the website channel as E1-9 (P0) with
> Telegram ingestion (E1-2) reprioritized to P1. The per-pilot channel mix remains an open
> product question (§11), which is safe because the schema and sink are channel-agnostic —
> a Telegram ingester later reuses the same tour store, the same LLM extraction schema,
> and the same validation harness. The opt-in invariant applies unchanged: only agencies
> that granted permission are crawled.

---

## 1. The core design problem

We want AI to analyze an agency website **once**, understand how tours are organized, and
produce a **reusable extraction procedure**. Steady-state crawling must be deterministic —
no AI inference per crawl. AI re-enters only when the crawler proves, with structured
evidence, that the stored procedure broke.

That splits the problem into four sub-problems:

1. **Representation** — what *is* an extraction procedure? (the critical choice)
2. **Execution** — how does the deterministic crawler run it at scale?
3. **The failure contract** — how does the crawler tell the AI *which part* broke?
4. **Lifecycle** — generation, validation, versioning, repair, rollback.

## 2. Representation: how to encode an extraction procedure

### Options considered

| | A. AI per crawl | B. AI-generated code (JS per site) | C. Declarative recipe (JSON DSL + one interpreter) |
|---|---|---|---|
| Deterministic | ✗ non-deterministic, accuracy drifts | ✓ | ✓ |
| Cost per crawl | ✗ LLM tokens every run | ✓ ~zero | ✓ ~zero |
| Safe to execute | ✓ | ✗ arbitrary LLM code needs sandboxing + review | ✓ interpreter only runs whitelisted ops |
| Validatable before use | — | ✗ only by running it | ✓ schema-validate (zod) before it ever runs |
| Diffable / versionable | — | ~ code diff, noisy | ✓ small JSON diff per version |
| **Partially regenerable** | — | ✗ regenerate whole file | ✓ patch one field rule / one nav rule |
| Debuggable | ✗ | ~ | ✓ each op maps 1:1 to a `recordStep` breadcrumb |
| Expressiveness | ✓ unlimited | ✓ unlimited | ~ bounded by op vocabulary |
| Scale (500 agencies) | ✗ cost | ✗ 500 deployed artifacts | ✓ 500 rows, one executor |

**Decision: C — a declarative recipe.** Every property we care about — determinism,
validation, diffing, *partial* repair, safe execution, dashboard debugging — falls out of
the representation being data instead of code. The one trade-off is an expressiveness
ceiling, which we manage two ways:

- The op/transform vocabulary is ours and grows deliberately. Each recipe records the
  `engineVersion` it needs, so old recipes keep running as the vocabulary evolves.
- Sites the DSL genuinely can't express get flagged for a hand-written `CrawlerProvider`
  (an extension point the boilerplate already has). We *measure* how often this happens;
  if it's rare, the DSL is right-sized. Target: DSL covers ≥80% of pilot agency sites.

Option A additionally violates the product's accuracy gate (E1-3: ≥95% on price/date) —
per-run inference means per-run variance. Option B is the classic trap: it demos well,
then becomes 500 unreviewed codebases written by a language model.

## 3. The Recipe DSL

A recipe models a site as a **graph of page types** connected by **navigation rules**,
with **extraction rules** and **assertions** attached to each page type. This shape covers
the full requirement: multi-category listings, pagination, nested listing pages, detail
pages, loops (visited-set gives cycle safety), and image extraction.

```jsonc
{
  "engineVersion": 1,
  "engine": "http",                    // "http" (cheerio) | "browser" (camoufox)
  "entrypoints": [
    { "url": "/tours", "pageType": "listing" },
    { "url": "/kish-tours", "pageType": "listing" }
  ],
  "pageTypes": {
    "listing": {
      "detect": [ { "selector": ".tour-card", "min": 1 } ],
      "navigate": [
        { "op": "follow", "selector": ".tour-card a.details", "to": "detail" },
        { "op": "paginate", "mode": "next-link", "selector": "a.pagination-next", "maxPages": 30 }
      ]
    },
    "detail": {
      "detect": [ { "selector": "h1.tour-title", "min": 1 } ],
      "identity": [                     // ranked strategies — first hit wins
        { "strategy": "url-pattern", "pattern": "/tour/(\\d+)" },
        { "strategy": "attr", "selector": "[data-tour-id]", "attr": "data-tour-id" },
        { "strategy": "content-fingerprint" }   // last-resort fallback
      ],
      "fields": {
        "title":       { "rules": [ { "selector": "h1.tour-title" } ], "required": true },
        "price": {
          "rules": [
            { "selector": ".price-box .amount", "transform": ["normalizeDigits", "parsePrice"] },
            { "jsonLd": "$.offers.price" }      // ranked fallback
          ],
          "required": true, "type": "number"
        },
        "departureDate": { "rules": [ { "selector": ".dates .go", "transform": ["normalizeDigits", "parseDate:jalali"] } ] },
        "hotelStars":    { "rules": [ { "selector": ".hotel .stars", "attr": "data-stars", "transform": ["toInt"] } ] },
        "images":        { "rules": [ { "selector": ".gallery img", "attr": "src", "many": true, "transform": ["absoluteUrl"] } ] }
      },
      "assertions": [
        { "field": "price", "minFillRate": 0.9 },
        { "field": "departureDate", "minFillRate": 0.8 }
      ]
    }
  },
  "limits": { "maxDepth": 4, "maxUrls": 2000 },
  "politeness": { "crawlDelayMs": 1500 }
}
```

Design points, each tied to a requirement:

- **Ranked fallbacks per field.** A field is a *list* of strategies (CSS selector+attr,
  JSON-LD path, meta tag, regex over URL/text), tried in order. The AI generator emits
  redundant strategies where the page offers them (JSON-LD is common on newer sites), so
  a cosmetic redesign often degrades gracefully instead of failing.
- **Whitelisted pure transforms.** `normalizeDigits` (Persian/Arabic), `parsePrice`,
  `parseDate:jalali|gregorian`, `toInt`, `trim`, `mapEnum:...`, `absoluteUrl`. Pure
  functions in the executor — the recipe can only *name* them, never define them. This is
  the sandbox boundary, and where market-specific hardening (Jalali dates, تومان/ریال
  units) lives once, not per site.
- **Explicit unknown, never guess** (Invariant 4, E1-3). A failed optional field yields
  `unknown`; transforms never coerce garbage into a value. A failed *required* field
  drops the item and emits a `FIELD_MISSING`/`FIELD_INVALID` failure record.
- **Repeated groups.** An item page type may declare `variants` (hotel options,
  `tour-variants-and-pricing.md` §3) and `departures` (the dates one tour leaves on, §11),
  each a `scope` selector plus ranked `fields` resolved inside each matched node. A rule's
  selector reads the node's descendants, or the node itself when no descendant matches, so
  `[data-date]` can read the scope node's own attribute. A `departures` group must declare
  `departureDate`; a node without a parsed one is dropped, and repeats of a date collapse
  into one. Field health is namespaced `variants.*` / `departures.*`.
- **Identity is a first-class ranked strategy** (E1-8 prerequisite). The source site's
  own ID is preserved verbatim whenever it exists — URL pattern, data attribute, JSON-LD
  `@id` — with a content fingerprint as documented last resort. `(target, externalId)` is
  the upsert key that makes new/updated/removed detection reliable across runs.
- **Assertions are the drift tripwires.** Page-level (`detect`, min item counts) and
  field-level (fill-rate thresholds) assertions are authored *into* the recipe at
  generation time, from what the AI observed as normal. Steady-state runs evaluate them
  mechanically — drift detection without AI.
- **Two engines, one DSL.** `engine: http` runs on the existing cheerio fetch path
  (cheap, most SSR agency sites); `engine: browser` runs the same recipe through
  `BrowserGateway`/Camoufox and unlocks extra ops (`click`, `scroll`, `waitFor`,
  `paginate.mode: load-more | infinite-scroll`). The AI chooses the engine during
  analysis (render the page both ways, compare) and records it in the recipe.

## 4. Execution: one generic provider

A single `RecipeCrawlerProvider` implements the existing `CrawlerProvider` interface
under one `siteKey` (e.g. `agency-site`). Per target it loads the **active recipe
version**, interprets it (BFS over the page-type graph, visited-set, limits), and emits
standard `RawCrawlItem[]` — so the whole existing engine (queue, scheduling, debug mode,
metrics, dashboard) works untouched. The sink is a `TourSink` in the new tour module.

Beyond items, every run produces a **health report** (persisted on the job, extending the
existing `CrawlJobStats` JSON — no migration pain):

```
pages: fetched / failed / byPageType
perField: attempted / matched / filled / transformFailed → fillRate
counts: itemsFound vs rolling baseline (median of last N runs)
traversal: complete + why not (see below)
failures: typed records (see §5)
```

**Traversal completeness** is reported by the **provider**, never inferred by a sink: only
the executor knows what it queued, what it reached and where it stopped. A run is
incomplete when a URL/depth/paginate limit cut traversal (`LIMIT_TRUNCATED`), a page failed
to fetch or failed its page-type `detect` (`PAGE_FAILED`), a follow rule matched nothing
(`NAVIGATION_BROKEN`), or an item was dropped for lack of a stable identity
(`IDENTITY_REJECTED`). Field-level gaps do **not** count: a page we read and could not
parse is still a page we reached, and that distinction is what keeps a recipe defect from
retiring inventory. A missing report reads as incomplete.

**Change detection** (E1-8 groundwork): upsert by `(target, externalId)`; a
content hash per item skips no-op writes and flags real updates. Absence is only evidence
when `traversal.complete` is true — an incomplete run changes no unseen row. A tour unseen
by one complete run becomes `candidate_removed` and **stays publicly visible**; unseen by a
second consecutive complete run it becomes `removed`. Two misses rather than one because a
false removal costs the agency real bookings while a stale listing costs one schedule
interval. Seeing the tour again restores `active` in that same run, and rows are never
deleted — removal is a reversible visibility state. Reconciliation is scoped to the
target's own `AgencyChannelEntity`, so a second channel cannot retire the first one's
tours and a hand-entered tour is never a candidate. Content writes and lifecycle decisions
share one persistence boundary.

Run outcomes are counted as `created` / `updated` / `unchanged` / `rejected` /
`candidateRemoved` / `removed` / `reactivated` on the job's stats. The older `skipped`
total remains only as the sum of `unchanged` and `rejected` for the admin job row; it
conflated an unchanged tour with an item we refused, so it answers nothing on its own.

### Per-tour change history (E1-13)

Those counters say *how many*; they cannot name the tour a run retired. `TourChangeEntity`
does, as one row per `(job, tour, kind)` with `kind` one of `created`, `updated`,
`missing_once`, `removed`, `reactivated` — written by `TourSink` inside the same unit of
work as the tour mutation, so a run that dies leaves neither the transition nor a row
claiming it. The uniqueness constraint plus a per-run read of what is already recorded is
what makes re-processing a job idempotent.

Three rules define the contract and none may be relaxed:

- **Changes only.** An unchanged tour seen on every scheduled run records nothing;
  freshness is `sourceSeenAt` plus the run aggregates. One observation row per tour per
  crawl would turn a diagnostic history into a second raw crawl log, and is deferred until
  a pilot investigation proves the changes-only stream insufficient.
- **No absence event an incomplete run did not commit.** `missing_once` and `removed`
  exist only where the same complete run performed the matching `sourceStatus`
  transition, so the event stream inherits the reconciliation safety rule above rather
  than restating it.
- **History starts when recording starts.** A run records `stats.changesRecorded` when
  the sink ran with history enabled. A run without it never said anything about
  individual tours, and the monitor says exactly that instead of rendering an empty list
  as "nothing changed". No migration synthesizes past events: current rows cannot prove
  which run caused a transition.

The event carries who/when/which run/which transition and nothing else — no raw payload,
field values, recipe rule, or snapshot. The tour's current row supplies the bounded
identifying title and source URL, and its current source presence is presented as a
current fact, kept visually apart from the historical events.

## 5. The failure contract (crawler → AI)

This is the piece that makes *partial* regeneration possible. Failures are typed, scoped
to the exact recipe rule, and carry evidence:

| Class | Meaning | Triggers AI? |
|---|---|---|
| `FETCH_FAILED` / `FETCH_BLOCKED` | network, 5xx, 403/anti-bot | **No** — infra/ops problem, retry policy + alert |
| `DETECT_FAILED` | page fetched but page-type `detect` assertions failed | Yes — layout changed or URL now serves different content |
| `NAV_BROKEN` | follow/paginate selector matched nothing; traversal starved | Yes — navigation rules only |
| `FIELD_MISSING` | field selector matched 0 nodes below fill-rate threshold | Yes — that field's rules only |
| `FIELD_INVALID` | matched but transform/type-check failed | Yes — that field's rules only |
| `VOLUME_ANOMALY` | items found ≪ baseline with no explicit failure | Yes — after manual-review flag |

Every failure record: `recipeVersion`, `pageType`, `ruleId`/`fieldName`, `url`,
`snapshotRef` (the fetched HTML or accessibility snapshot, stored to S3/RustFS), and
evidence samples (what *did* match nearby). The repair prompt is assembled from exactly
this — old rule + failure + fresh snapshot — not "here is the whole site, start over."

**Later M5 escalation design (not implemented):** transient page failures use the existing
HTTP timeout/retry/backoff. Structural failures would need to persist across consecutive
runs before an automatic repair is considered; failed repairs would reach human review.
Fetch-class failures never trigger AI. The launch work below adds operational recovery
and human attention without enabling automatic recipe repair or whole-crawl retry.

### Reading the same evidence as an operator verdict (E1-13)

The failure contract has a second consumer besides repair: a person deciding which
agency to look at next. `agency/agency.crawl-monitor.service.ts` and its DTO derivations
produce **one health verdict per
configured agency** from the newest *non-canceled* job, in this precedence — `running`
(pending/queued/running), `failed`, `warning`, `healthy`, `never_run`.

Two rules in that derivation are the whole point, and neither may be relaxed:

- **`COMPLETED` is not health.** A completed run is `warning` unless it carries a health
  report *and* `traversal.complete` *and* no typed failure *and* zero rejected items. A
  run with no report at all is `warning`, never `healthy`: the provider never said what
  it saw, so a clean verdict would be invented.
- **A volume change is only a change when both endpoints are complete.** `found` is
  compared between consecutive completed runs, but the comparison is marked unreliable
  unless both runs reported a complete traversal — a run that saw half the site finding
  half the tours is evidence about the run, not about the agency's inventory.

Ownership is resolved through `AgencyChannelEntity.crawlTarget`, so a target no website
channel links to cannot appear in an agency answer, and `CrawlTargetEntity` gains no
`agencyId`. The read model therefore lives in the agency module (beside
`AgencyOverviewService`, the other cross-domain composition) rather than in
`CrawlerModule`, which stays domain-agnostic and never imports an agency.

`snapshotRef`, `ruleId` and `recipeVersion` are repair inputs and stay out of the
operator projection; run detail carries the typed failure class, page type, field, URL,
count and a bounded evidence sample, plus a bounded error string and whether a debug
trace exists — never the trace itself.

## Launch reliability contracts (approved 2026-10-30; E1-14/15/16 implemented)

The no-Instagram launch promotes three bounded hardening slices: E1-14 shared HTTP
pipeline correctness, E1-15 run recovery and E1-16 freshness. The 2026-11-08 correction
replaces E1-14's pilot-specific cleanup with existing-process correctness for Iranian and
foreign sources. The existing monitor, recipe authoring,
validation, image mirroring and safe-removal behavior remain built foundations. The task
queue owns execution state and dependencies; this section prescribes the approved result,
not a claim that the launch gates already passed.

### Existing HTTP pipeline correctness

Implemented 2026-11-09 (E1-14). The registered `agency-site` path — active recipe →
`RecipeCrawlerProvider` → `CheerioFetchClient` → executor/transforms → health →
`TourSink` — has a cross-boundary proof in `extraction/executor/recipe-pipeline.spec.ts`
and `extraction/recipe/recipe-workflow.spec.ts`, run over loopback HTTP against the
synthetic corpus in `extraction/testing/reference-corpus/` (one Persian/Iranian source,
one English/foreign source). Expected items are hand-reviewed literals, not transform
output; the comparator shares those transforms, so its agreement alone is not
independent validation. The corpus proves the shared process, not any live site.

Shared contract:

- **Final URL.** HTML and binary reads report the response's final URL after redirects.
  Links, URL identities, images and `sourceUrl` resolve against it, and the canonical URL
  joins the visited set. A page whose redirect lands off the target's site is not read:
  `FETCH_FAILED` ("redirected off-site"), traversal incomplete. Regression replay serves
  each snapshot at its sampled final URL, so trailing-slash forms match runtime.
- **Amounts.** `parsePrice` keeps exactly one amount in its own unit after Persian/Arabic
  digits and the Persian separators (`٬`, `،` → grouping; `٫` → decimal) are normalized.
  Accepted spellings: plain digits, `.` decimal with 1–2 places, `,`-grouped thousands
  with an optional `.` decimal, and integers dot-grouped in two or more groups. Ranges,
  several numbers, scale words (`هزار`, `میلیون`, `thousand`, …), comma decimals, a
  single ambiguous dot group (`12.500`), mixed conventions (`1.890,00`) and other
  groupings give null. No locale is inferred from the domain and nothing is converted.
- **Dates.** `parseDate:jalali|gregorian` accepts a day only if it exists in that
  calendar (no non-leap 30 Esfand, 31 Mehr or 29 February) and returns UTC midnight,
  whatever the server's zone. The `*Raw` field keeps the source text either way.
- **Sink storage.** Tour and variant amount columns hold whole units. A fractional
  extracted price is stored as explicit null (it clears a stale stored value), never
  truncated; a string number is read only when the whole string is one number.
- **Transport and traversal.** Timeouts, 429 and 5xx retry within the page (default two
  retries); 401/403/429 are `FETCH_BLOCKED`, others `FETCH_FAILED`. A failed page,
  failed detect, off-site redirect or URL/depth/page limit is incomplete; a normal
  pagination end, an optional-empty listing or a missing optional field is not.
  Duplicate and cyclic links are fetched once. Zero fetched pages still throws after
  health is reported.

Known limits, deliberately not addressed here:

- A fractional foreign price stays unknown until amounts can be stored in minor units.
- A missing currency still defaults to `IRT` in the sink. A foreign recipe must state
  or detect its currency.
- Only `y-m-d`/`y/m/d` dates are read. Prose and day-first dates stay raw.
- Following a redirect still makes the one request to the off-site host; only reading
  the page is refused.

These extraction, validation and image clients use ordinary direct HTTP. The corpus does not show that any country or network is
reachable, and it does not enable browser-only sources. Whole-job scheduling and
recovery are E1-15 (next section); age and deadlines remain E1-16.

Individual sources still need consent and accurate configuration before public use,
and their own sample/recipe evidence carries later maintenance. The known pilot
destination defects must be fixed before those sources feed a destination backfill.

### Scheduled-run ownership and recovery

Implemented 2026-11-09 (E1-15); the lifecycle walkthrough is
[crawler-lifecycle.md](../crawler/architecture/crawler-lifecycle.md#4-processing-the-worker).

- **One live run per target.** A partial unique index on `crawl_job_entity(target_id)`
  over `pending`/`queued`/`running` is the claim every enqueue path (cron, run-now, setup,
  tools) races on. A refused claim returns the live run.
- **Occurrences.** A schedule occurrence is its intended UTC due instant. It is claimed by a
  compare-and-set that moves `crawl_schedule_entity.last_occurrence_at` forward, conditioned
  on the schedule `revision` the cron was registered under. Runs carry
  `(schedule_id, scheduled_for)`, which is unique too. Bootstrap claims at most each
  schedule's newest due occurrence. An occurrence that finds a live run is served by that
  run. Editing, pausing or resuming bumps the revision, owes nothing before the change, and
  cancels that schedule's unstarted runs; an executing run is left alone.
- **Dispatch.** Bull id `crawl-job-<id>`, one delivery per attempt (`attempts: 1`). Each
  attempt is counted before the add; a late acknowledgement moves only a still-`pending`
  row. Queue calls time out after 5 s rather than waiting on Redis's offline queue.
- **Ownership.** A worker starts a run only by the conditional move to `running`, which
  sets a lease token, a two-minute lease and a two-hour deadline. It renews every 30 s; a
  renewal past the lease or the deadline is refused, and refusal or the deadline aborts the
  provider's signal. Cancel clears the token.
- **Commit.** The sink and the run's `completed` row commit in one transaction, after a
  `FOR UPDATE` lock re-checks token, lease and deadline. A post-commit/pre-ack crash leaves a
  completed row; redelivery finds it and does nothing. Effects outside the database (image
  deletion, owner notification) run through `CrawlSinkContext.afterCommit` once committed.
- **Reconciliation** (bootstrap and every minute). Running rows with a lapsed lease become
  `failed/interrupted`, past the deadline `failed/timed_out`, and leaseless rows
  `failed/legacy_unknown`. Rows locked by a committing worker are skipped
  (`SKIP LOCKED`). This is decided from the database alone. Unstarted rows the queue does
  not hold are re-added under the same id, at least 60 s apart, three attempts in total;
  then `failed/dispatch_failed`, which releases the claim. A queue that cannot be inspected
  decides nothing.
- **No automatic whole-crawl retry.** An interrupted or timed-out run wrote nothing; an
  operator starts a new one. Page-level transport retries are unchanged (§Existing HTTP
  pipeline correctness).

A complete run's reconciliation also ignores tours it created itself. MikroORM's auto-flush
had returned them to the unseen-tour query, which marked every new tour missing on its
first run.

Rollout: the migration adds the columns and indexes and records duplicate live rows as
`legacy_unknown`. Stop old workers before starting new ones; their leaseless runs are
finalized as `legacy_unknown`, never as successful. A source that needs more than two hours
must be profiled and given an explicit bound before it is scheduled.

### Source coverage and tour freshness

Implemented 2026-11-09 (E1-16).

- **Deadline rule.** Evidence is overdue at the second expected occurrence after it. The
  occurrence comes from the source's own cron and timezone, using the real fire instants
  including DST gaps (`freshnessDeadline`, `crawl-coverage.service.ts`). Only an enabled
  schedule yields a deadline. Without one, freshness is `unknown`, never assumed.
- **Freezing.** The deadline is frozen when the evidence is taken: by the worker inside
  the run's commit transaction, under the schedule in effect then. Schedule edits, pauses
  and restarts never move it.
- **Source coverage** (`crawl_target_entity`):
  - `coverageVerifiedAt` is the start of the newest run with an explicitly complete
    traversal; partial runs, fresh tours and enqueues never move it.
  - `coverageDueAt` is its frozen deadline.
  - `coverageEnrolledAt` is the policy start for a source never read completely: the
    anchor for its first expected refreshes, never shown as a read.
- **Per tour.** The sink stamps `sourceSeenAt` and `sourceFreshUntil` on exactly the tours
  a run observed, including tours seen during a partial run. Unseen tours keep their own
  evidence.
- **Hand-entered tours** have no source observation and report their edit time.
  Freshness never edits `sourceStatus` or capacity, and never changes visibility.
- **Enrollment.** Rows without a frozen deadline get one from stored evidence and the
  current enabled schedule, at bootstrap and every minute. A source uses its newest
  stored complete run, or else is enrolled now; a crawled tour uses its own
  `sourceSeenAt`. No new read is invented.
- **One derivation** (`tour.freshness.ts`) answers public and agency reads alike:
  `current`, `stale` or `unknown` with `lastObservedAt`/`confirmBy`, or `agency` with
  `updatedAt`. Stale or unknown crawled tours stay listed. Their pages replace any
  "available" claim, including per-option ones, with a "Confirm with agency" notice
  beside price and capacity, and keep the recorded capacity as a labelled past record.
  Sold-out and unknown capacity show as recorded.
- **Monitor.** It carries `coverage` (`current`/`overdue`/`unknown`, last complete
  refresh, due time) beside health and schedule. An overdue source counts under Needs
  attention whatever its health verdict; the summary counts partition the rows.
- **Alerts.** `AgencyCrawlFreshnessService` sends one `crawl_source_overdue` in-app event
  per accepted platform admin per episode, linking to the agency crawl page. An episode
  is identified by its frozen deadline, so only new complete coverage starts another;
  `agency_crawl_overdue_alert_entity` records each `(target, dueAt, recipient)` claim
  before the send. Paused sources are shown as overdue but not alerted on. There are no
  agency, SMS/email or recovery alerts.

## 6. Where AI actually runs (three points, all outside the crawl path)

**1. Onboarding — analyze & generate.** A queued, agentic job (tool loop: fetch page /
render page / list sitemap): sample URLs, cluster them into page types by URL pattern +
DOM shape, locate tour listings and detail pages, then emit a recipe as **structured
output validated against the DSL's zod schema** (invalid output → automatic retry with
the validation errors). Input representation: Camoufox accessibility snapshots where
possible (~90% smaller than HTML — already noted in `extraction-pipelines.md`), trimmed
HTML otherwise.

**2. Validation — LLM as ground truth, once.** Execute the draft recipe on a sample of
pages; independently LLM-extract the *same* pages straight into the tour schema; compare
field-by-field. The accuracy gate is E1-3's, applied per site: **price/date ≥95%, other
fields ≥85%** — below gate, no activation. The labeled sample is **persisted** as the
site's regression set: every future repair is validated against it plus fresh samples,
so repairs can't silently regress. In Phase 1 activation also requires a human approve
click in the dashboard (Invariant 5: human-in-the-loop before automation).

**3. Repair — scoped patch.** Input: failing rules + failure records + snapshots. Output:
a patch to only those rules, producing a new immutable version. Re-validate (regression
set + fresh sample) → human approve (Phase 1) → activate.

Every call runs through the existing AI module, so token/cost accounting per agency comes
free via `AiUsageEntity` — generation cost per agency is a real unit-economics number the
business will want.

## 7. Storage & versioning

```
ExtractionRecipeEntity
  target FK · version (int, immutable) · status: draft|validating|active|rejected|retired
  spec (json — the recipe) · engineVersion
  generation: { model, promptVersion, tokens, costUsd, parentVersion, trigger: onboard|repair, diffSummary }
  validation: { sampleSize, perFieldAccuracy, gatePassed, reviewedBy }

SiteSampleEntity  (the regression set)
  target FK · url · snapshotRef (S3) · labeledExtraction (json) · labeledAt

TourEntity / TourSourceEntity  → §8
```

Versions are immutable; **activation is a pointer flip**, rollback is the same pointer
flip backwards. The version diff is a small JSON diff — reviewable in the dashboard in
seconds. Snapshots live in object storage with a retention policy (keep regression-set
snapshots forever; run-failure snapshots ~30 days).

## 8. Tour schema (E1-1) and dedup readiness (E1-8)

One schema, one engine (Invariant 2). All services read only this:

| Group | Fields |
|---|---|
| What | `destination`, `origin`, `hotelName`, `hotelStars`, `flightType`, `nights`, `services[]` |
| When | `departureDate`, `returnDate` (ISO + original source string — Jalali round-trip safety) |
| Price | `priceAmount`, `priceCurrency`, `priceBasis` (per-person/room) |
| Capacity/freshness (E8 depends on these) | `capacityStatus: available|filled|unknown`, `capacityConfirmedAt`, `sourceSeenAt` |
| Provenance | `agency` FK, `channel` (website/telegram/manual), `externalId`, `sourceUrl`, `images[]`, `rawRef` |
| Dedup (E1-8) | `fingerprint` — normalized hash of (destination, hotel, dates, nights, flightType) |

- Every extractable field is nullable with `unknown` as an explicit, displayed state —
  the B2C index's "نامشخص" label (E8) needs this at the schema level from day one.
- **Two identity layers:** `(channel, externalId)` = *this agency's tour* (update/removal
  tracking); `fingerprint` = *the same market tour across agencies* (dedup candidate
  grouping). Dedup UX is Phase 2, but the fingerprint is computed and stored from the
  first crawl, so E1-8 becomes a query problem, not a migration problem.
- The Telegram/bot/manual channels (E1-2, E1-5, E1-6) later write to this same table
  through the same sink pattern — channel is provenance, not architecture.

## 9. Boilerplate adjustments needed

1. **Many targets per provider.** `CrawlTargetEntity.siteKey` is `@Unique()` — today one
   target per provider. The recipe provider is one provider serving N agency targets.
   Drop the unique constraint (registries already resolve by `siteKey`; job/schedule flow
   is per-target and unaffected). This is the only engine-core change.
2. **AI module: structured output.** `AiService.complete` returns plain text. Add a
   `completeStructured<T>(schema, ...)` (JSON-schema/tool-call mode via OpenRouter) with
   validate-and-retry. Everything in §6 depends on it.
3. **Dedicated queue.** Recipe generation/repair jobs go on their own Bull queue
   (`extraction-ai`), not the crawl queue — AI latency/cost and crawl throughput scale
   independently.
4. **`CrawlJobStats` extension** for the health report (json column — additive).
5. **New modules** (standard NestJS feature-module shape, per `adding-a-website-integration.md`):
   - `agency/` — agency + channel + opt-in consent (minimal; E4 grows it later).
   - `tour/` — schema (§8), `TourSink`, read API ("تورهای من" view, E4-4, reads from here).
   - `extraction/` — recipe entity/DSL schema, `RecipeCrawlerProvider` (http first),
     transform library, validation harness, drift detector, repair orchestrator,
     registration wiring.
6. **Dashboard** (`dashboard/crawler` domain grows): recipe versions + JSON diff view,
   validation report, per-field health trend, repair/review queue, approve/rollback
   actions. Existing debug-mode tracing already gives step-by-step recipe execution
   views for free.

## 10. Phase 1 work plan (ordered, each step shippable)

| # | Milestone | Content | Gate / proof |
|---|---|---|---|
| M0 | Boilerplate adjustments | §9.1–9.4 | `lint` green; existing crawler dashboard still works |
| M1 | Tour + agency modules | schema, sink, read API, manual entry (doubles as E1-6 groundwork) | tours visible in panel from manual input |
| M2 | Recipe DSL v1 + executor (http engine) | **hand-written** recipes for 2–3 real pilot agency sites | recipes extract full catalogs incl. pagination + images + stable IDs |
| M3 | Validation harness | LLM ground-truth comparison, accuracy scoring, regression-set storage | E1-3 gate measurable per site (this *is* the Phase-0 gate tooling) |
| M4 | AI generation | analysis agent → draft recipe → M3 validation → human approval | AI-generated recipe passes gate on a fresh pilot site |
| M5 | Drift + repair loop | health reports, failure records, escalation, scoped repair | induced breakage (site HTML change) → targeted patch, not full regen |
| M6 | Browser-engine recipes | Camoufox path + interaction ops | one JS-rendered pilot site onboarded |

Backlog mapping: M1 → E1-1, M2 → E1-9 (hand-written recipes), M3 → E1-3/E1-10 (validation
harness), M4 → E1-10, M5 → E1-11, M6 → E1-12.

**The key sequencing decision is M2 before M4:** hand-author recipes for real agency
sites *before* building the generator. This proves the DSL can express the market's
actual site shapes (the whole design risk) with zero AI cost, ships a working crawler for
pilot agencies early, and gives the generator a proven target format plus reference
examples for its prompt. If the DSL fails at M2, we've lost a week, not the architecture.

## 11. Risks & open questions

- **DSL expressiveness** — main risk; de-risked at M2 with real sites. Escape hatch:
  hand-written provider per site (existing seam). Track the ratio.
- **Agency sites that are effectively page-builders / Instagram embeds with no real tour
  pages** — don't force the website channel; route those agencies to Telegram/bot/manual
  channels (same sink). The channel mix is a per-agency onboarding decision.
- **Anti-bot / rate limits** — mitigated by opt-in (agencies can whitelist us), politeness
  defaults per recipe, Camoufox for the hard cases.
- **Jalali dates / Persian digits / price units** — concentrated in the transform library
  by design; keep transforms pure so they're trivially testable once the test harness
  stabilizes.
- **Snapshot storage growth** — retention policy in §7.
- **Open (product):** the backlog now runs website-first (E1-9 P0, Telegram E1-2 → P1);
  what remains open is the channel mix *per pilot agency* — decided in pre-sale meetings.
  Architecture is channel-agnostic either way; the answer only reorders backlog after M4.
- **Open (product):** repair autonomy end-state — Phase 1 keeps human approval on every
  activation; define the metric (e.g. X consecutive clean auto-validations) that later
  unlocks auto-activation for repairs.
