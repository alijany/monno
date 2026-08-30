# Task — Trace crawl changes for each tour

**Written:** 2026-08-30 · **Product backlog:** E1-13 in `docs/product/mvp.md`
**Depends on:** `2026-08-30-agency-crawl-monitor.md` landed
**Source:** Founder-approved crawler-monitoring request and UX/code audit on 2026-08-30

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `apps/pwa/AGENTS.md`; the landed agency crawl monitor;
`docs/engine/e1-extraction-engine.md` section 4; `docs/engine/e4-agency-shell.md` section 2.7;
and the files below. **Do not read:** browser/Camoufox implementation, removed resource
metrics, M4/M5 AI generation or repair, public tour cards, manual-tour editing, Instagram,
or `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/tour/tour.sink.ts
  one transaction that classifies created/updated/unchanged and source lifecycle changes
apps/core-api/src/tour/tour.entity.ts
apps/core-api/src/tour/tour.constants.ts
  current tour identity, sourceSeenAt and active/candidate_removed/removed state
apps/core-api/src/crawler/jobs/crawl-job.entity.ts
  owning run for every recorded change
apps/core-api/src/libs/orm/orm.entity.base.ts
apps/core-api/migrations/
  persistence and production migration precedents
apps/pwa/src/app/[locale]/dashboard/crawler/agencies/[agencyId]/
  agency monitor detail and run disclosure delivered by the prerequisite brief
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.types.ts
  existing agency-safe `seen` / `missing_once` / `removed` terminology precedent
```

**Task-specific invariants.**

- Do not reconstruct history from a tour's current `sourceStatus`, `updated_at` or
  `sourceSeenAt`; those values cannot prove which earlier run caused a change.
- Record only meaningful changes. An unchanged tour seen on every scheduled run must not
  create a history row; lightweight monitoring must not become a second raw crawl log.
- A first miss is `missing_once` and remains public; a second consecutive complete miss is
  `removed`; an incomplete crawl produces neither event.
- Event persistence belongs to the same unit of work as the tour mutation and job result.
  A failed/rolled-back sink must leave neither a tour change nor an orphan event.
- History begins when this feature lands. Older runs remain honestly unavailable; no
  migration may synthesize past events.

## 1. Outcome

From an agency's crawler monitor, an admin can see exactly which tours were created,
changed, missed once, removed or restored by each crawl, then expand one tour to follow its
change timeline across runs. This closes the diagnostic gap between an aggregate count and
the affected inventory without storing a noisy row for every unchanged observation.

## 2. Evidence and reason

**[OBSERVED]** `TourSink` knows the affected tour and classifies every meaningful outcome
while applying it, but only aggregate counters survive on `CrawlJobEntity.stats`.

**[OBSERVED]** `TourEntity` stores current `sourceStatus` and `sourceSeenAt` but no producing
job or event history. `updated_at` also changes for reasons outside source lifecycle. A
per-tour timeline built from these fields would invent intermediate states and run
attribution.

**[OBSERVED]** incomplete traversal deliberately performs no unseen-tour reconciliation.
The event stream must preserve that safety decision: no `missing_once` or `removed` event
exists unless the same complete run committed the matching source-state transition.

**[HYPOTHESIS]** a changes-only timeline gives early operators enough evidence to identify
the affected tour and recipe/run without the storage cost and visual noise of unchanged
observations. Validate against real pilot investigations before adding full observation
history or retention controls.

## 3. Decided behavior

1. Add a crawler-owned/tour-produced change entity extending the ORM base. Each row belongs
   to one `CrawlJobEntity` and one `TourEntity`, and has exactly one kind:
   `created`, `updated`, `missing_once`, `removed`, or `reactivated`. Enforce uniqueness for
   `(job, tour, kind)` and index job, tour and creation time for the required reads.
2. `TourSink` records events in its existing persistence boundary:
   - a new persisted tour records `created`;
   - an existing active tour whose extracted content actually changes records `updated`;
   - a previously missing/removed tour seen again records `reactivated`, plus `updated` when
     its content also changed;
   - reconciliation from active to candidate-removed records `missing_once`;
   - reconciliation from candidate-removed to removed records `removed`.
   Unchanged tours, rejected raw items and incomplete-run absences record no tour event.
3. Do not copy raw payload, field values, recipe selectors, screenshots or exception text
   into the event. The event answers who/when/which run/which transition; current tour
   presentation supplies the bounded identifying title and source URL.
4. Add admin-only, paged monitoring reads for changes within an agency and timeline within a
   tour. Every query verifies the tour belongs to the agency resolved from the route and
   limits its result. Extend job detail with its change rows and total without placing the
   full list into agency overview responses.
5. Add a `Tour changes` tab to the landed agency monitor detail. It supports event-kind and
   tour-title/source-URL search, defaults newest first, and groups rows by crawl run. Each
   row identifies the tour, uses localized change wording, links to the source when present,
   and exposes the run detail that caused it.
6. Expanding a tour row shows its ordered change timeline: created/updated/source lifecycle
   event, localized timestamp, run status and a link back to that run. At the top, show the
   tour's current source presence and last-seen time as current facts, visually separate
   from historical events.
7. For jobs before event recording, say `Tour-level changes were not recorded for this
   run`; do not render an empty list as `no tours changed`. For later jobs with zero events,
   say `No tour content or source status changed` and keep aggregate rejected/unchanged
   counts in run detail.
8. Use the same Persian terms already established for agency inventory: `دیده‌شده`,
   `یک بار پیدا نشد`, `حذف‌شده از فهرست`, with concise operator verbs for created, updated
   and restored. Add Persian keys first and a natural English set; do not surface enum names.
9. Use row disclosure/timeline composition and existing semantic tones; do not add a chart,
   audit-log or timeline dependency. On mobile, the event, timestamp and status precede URLs
   and run metadata, and every disclosure remains keyboard and touch accessible.

## 4. Scope

**In:**

- One focused change-history entity and explicit production migration.
- Atomic event recording for meaningful `TourSink` outcomes, with focused transaction and
  lifecycle tests.
- Admin agency/run/tour change-history reads integrated into the crawler monitor.
- Per-run change groups and per-tour timeline disclosure in Persian and English.

**Out:**

| Deferred | Why it stays out |
|---|---|
| One observation row per unchanged tour per crawl | High-volume noise; current `sourceSeenAt` plus run aggregates answer freshness. |
| Field-by-field before/after values or raw snapshots | Larger privacy/storage/debug contract; not needed to identify the affected tour and run. |
| Synthetic history for existing jobs | Current rows cannot prove historical transitions. |
| Manual tour edit audit log | This task records crawler-caused changes only. |
| Agency-facing timeline | The initial need is operator diagnosis; agency copy intentionally hides crawler internals. |
| Alerting, drift repair and rollback | Remain parked M5 capabilities. |
| A general audit/event framework | One bounded entity follows the existing crawler/tour ownership seam. |

## 5. Decisions and blockers

The prescribed behavior is decision-complete, but implementation is blocked until
`2026-08-30-agency-crawl-monitor.md` lands because this task extends its API contracts,
agency detail route and run disclosure.

## 6. Verification bar

- The explicit migration creates the bounded event table, uniqueness and indexes; rollback
  affects only that table/indexes and does not rewrite existing tour/job data.
- Focused sink tests prove created, updated, reactivated+updated, missing-once and removed
  events point to the committing job and tour; unchanged, rejected and incomplete-run
  absences create none. A thrown/rolled-back sink leaves no event or partial tour transition.
- Duplicate handling/retry cannot create the same `(job, tour, kind)` twice. An agency/tour
  mismatch and a non-admin request cannot read history.
- A run created before the feature and a later run with zero changes render their two
  distinct empty messages. No UI or API claims old history exists.
- In both locales at wide and 390px viewports, an admin can filter tour changes, open a
  tour's timeline, identify the producing run, distinguish `missing once` from `removed`,
  return to run detail, and operate every disclosure by keyboard and touch without overflow.
- Pagination/search remain bounded with a fixture containing more than one page of events;
  list responses contain no raw crawl payload, recipe body, snapshot, screenshot or
  before/after field value.
- `pnpm --filter core-api lint` and `pnpm --filter pwa lint` pass with no unrelated auto-fix
  diff; focused backend tests and the rendered/API validation required by the app guides
  pass.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e1-extraction-engine.md` section 4: changes-only per-tour event contract and history start boundary. |
| Milestone status, blocker, or next step | `docs/e1-state.md` — E1-13 monitoring status/next step. |
| Product scope, priority, or gate | `docs/product/mvp.md` — E1-13 only if its approved scope or priority changes. |
