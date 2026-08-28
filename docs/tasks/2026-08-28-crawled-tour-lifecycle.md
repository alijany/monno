# Task — Retire missing crawled tours without false removals

**Written:** 2026-08-28 · **Product backlog:** E1-1 / E4-4 / E7-1 in `docs/product/mvp.md`
**Depends on:** nothing
**Source:** Founder-approved dashboard/crawl-insight review on 2026-08-28, expanded to cover public-listing and SEO correctness

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `docs/engine/e1-extraction-engine.md` sections 4–5;
`docs/engine/e4-agency-shell.md` §2.7; `docs/engine/e7-public-site.md` visibility decisions;
and the crawler/tour files named below. **Do not read:** crawler browser/resource metrics,
recipe generation or AI repair, dashboard presentation, Instagram/publishing, lead flows,
or `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/tour/tour.sink.ts
  sourceSeenAt upsert boundary and variant reappearance/removal precedent
apps/core-api/src/tour/tour.constants.ts
apps/core-api/src/tour/tour.entity.ts
  existing active → candidate_removed → removed lifecycle vocabulary
apps/core-api/src/tour/tour.visibility.ts
  one public query + per-tour blocker contract
apps/core-api/src/tour/tour.service.ts
apps/core-api/src/tour/dtos/my-tour.dto.ts
  agency operational views and public-listing explanation
apps/core-api/src/crawler/jobs/crawl-health.types.ts
apps/core-api/src/extraction/executor/recipe-executor.ts
  typed run health and the only layer that knows whether traversal was complete
apps/core-api/src/crawler/sink/crawl-sink.interface.ts
apps/core-api/src/crawler/jobs/crawl-job.entity.ts
apps/core-api/src/crawler/jobs/crawl-job.processor.ts
  persisted run outcome contract
```

**Task-specific invariants.**

- Reconciliation applies only to website-derived tours owned by the target's linked
  `AgencyChannelEntity`. Manual tours and another target/channel are never candidates.
- Absence is evidence only after a complete inventory traversal. A failed, truncated,
  debug-limited, navigation-broken, identity-rejecting or otherwise incomplete run cannot
  change an unseen tour's source status.
- One complete miss is caution, not removal: `candidate_removed` remains publicly visible.
  Two consecutive complete misses are confirmation: `removed` is excluded everywhere the
  shared public visibility rule is used.
- Seeing a candidate or removed tour again restores `active` in the same successful run.
  Crawl-owned content follows the source; agency-confirmed capacity remains untouched.
- Existing values are never erased because a field was absent from extraction.

## 1. Outcome

When a tour disappears from an agency website, Veravoy waits for confirmation from a second
complete crawl before removing it from the traveler directory. A partial or broken crawl
cannot hide live inventory, a genuinely removed tour does not remain public forever, and a
tour that returns becomes active again without manual repair.

## 2. Evidence and reason

**[OBSERVED]** `TourSink` refreshes `sourceSeenAt` for observed rows but does nothing with
unseen tour rows; its own comment says grace-period reconciliation lands later. The existing
`candidate_removed` and `removed` enum values therefore do not currently describe a live
ingestion transition.

**[OBSERVED]** `publicVisibilityWhere()` accepts only `active`, while
`tourListingBlocker()` treats every non-active value as `source-removed`. Reusing that rule
unchanged for the first miss would make `candidate_removed` disappear immediately and defeat
the stated grace period.

**[OBSERVED]** run health records failures and page counts, and the executor knows whether
its URL/page limits stopped traversal, but the persisted health contract has no explicit
complete/incomplete result. The sink cannot safely infer global absence from the current
payload alone.

**[OBSERVED]** the existing `skipped` total combines an unchanged existing tour with an
item rejected for missing `externalId`. That number cannot truthfully be shown to an agency
as either “unchanged” or “rejected”.

## 3. Decided behavior

1. Add an explicit traversal-completeness result to `CrawlRunHealthReport`; the provider,
   not the sink, owns it. The recipe executor reports incomplete when a configured/run limit
   truncates queued traversal, any page fetch/detect/navigation failure prevents a complete
   inventory, or an emitted tour cannot be reconciled because its stable identity is absent.
   Field-level missing/invalid values alone do not make navigation incomplete.
2. Split the tour sink's ambiguous `skipped` outcome into agency-meaningful counters while
   preserving any compatibility field still needed by the admin crawler UI: `unchanged`,
   `rejected`, `candidateRemoved`, `removed`, and `reactivated`, alongside `created`,
   `updated`, and `found`. Persist these on the crawl job.
3. After all observed tours and variants have been applied, reconcile unseen website tours
   for that exact source channel only when the run is complete:
   - `active` unseen once → `candidate_removed`;
   - `candidate_removed` unseen again → `removed`;
   - `removed` remains removed on later misses;
   - any observed candidate/removed row → `active` and increments `reactivated`.
   Perform content writes and lifecycle reconciliation in one persistence boundary so a
   failed run cannot leave a partial removal decision.
4. Treat `candidate_removed` as provisionally source-present in both forms of the shared
   visibility rule. It remains in public list/detail results and in the agency's active
   operational set. Only `removed` produces the `source-removed` blocker and public 404.
5. Expose a bounded agency-facing source-presence value on `MyTour` for crawled rows
   (`seen`, `missing_once`, `removed`) rather than leaking crawler job ids, raw source
   status machinery or failure evidence. Manual rows omit it.
6. Do not send a notification on every transition. The dashboard overview brief owns quiet
   persistent visibility; repeated crawl notifications remain out of scope.

## 4. Scope

**In:**

- Recipe-run completeness reporting, persisted crawl outcome counters, and focused coverage.
- Two-complete-miss tour reconciliation and reactivation for website channels.
- Candidate-versus-removed behavior in public visibility, agency operational views and
  the agency-facing DTO.
- Durable engine/state corrections where current “implemented” wording overstates removal.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Dashboard insight card and Persian/English copy | Owned by the dependent overview/UI briefs. |
| Server-rendered tour detail, sitemap and metadata | Owned by the dependent SEO lifecycle brief. |
| Automatic AI recipe repair or rolling-baseline anomaly detection | M5 remains parked; lifecycle safety only consumes explicit run completeness here. |
| Agency “run now” control | Crawl execution remains an operator/schedule responsibility. |
| Deleting tour rows or stored images | Removal is a reversible visibility state; hard deletion would destroy recovery and provenance. |
| Per-variant missing-across-run reconciliation | A variant already reconciles within an observed tour; whole-tour absence is the approved risk addressed here. |

## 5. Decisions and blockers

None — this brief is decision-complete. Two consecutive complete misses are the approved
threshold. The first miss remains public; false removal is costlier than one additional
schedule interval of stale inventory.

## 6. Verification bar

- `pnpm --filter core-api lint` passes and focused tour-sink/visibility tests pass.
- Starting from an active crawled tour, one complete run that does not observe it stores
  `candidate_removed`; both `GET /public/tours` and `GET /public/tours/:id` still return it,
  and `GET /tours/me` reports `missing_once` without a listing blocker.
- A second consecutive complete miss stores `removed`; the public list excludes it, the
  public detail API returns 404, and `GET /tours/me` reports `removed` plus the existing
  `source-removed` blocker.
- A candidate and a removed tour observed again return to `active` in the same run and
  preserve agency-confirmed tour/variant capacity.
- A failed run, a run stopped by URL/page limits, a navigation/fetch/detect failure, or a
  batch containing an identity-rejected item changes no unseen tour status.
- Two website channels with overlapping external IDs cannot change each other's rows, and
  no manual tour is reconciled.
- Run stats distinguish unchanged from rejected items and record candidate, removed and
  reactivated counts without exposing raw crawl data through the agency DTO.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e1-extraction-engine.md` change detection; `docs/engine/e4-agency-shell.md` §2.7 source presence; `docs/engine/e7-public-site.md` visibility lifecycle. |
| Milestone status, blocker, or next step | `docs/e1-state.md` only to correct the implemented-vs-parked boundary for safe source removal. |
| Product scope, priority, or gate | `docs/product/mvp.md` only if the E1/E4/E7 requirement wording changes. |
