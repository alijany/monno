# Task — Verify launch-source destinations and complete catalogue coverage

**Written:** 2026-10-30 · **Product backlog:** E1-14 (`docs/product/mvp.md`)
**Depends on:** the existing recipe executor, agency website consent/review, and M3 validation
**Source:** Founder-approved launch revision, 2026-10-30: launch without direct Instagram;
complete the crawler's data-quality and catalogue-coverage evidence for the first agencies.

## 0. Working set

**Read:** backend app guide; `docs/e1-state.md` Validation state; engine §4 and
§Launch reliability contracts; the existing M3 validation and regression contracts.
Read the frontend guide only if the existing validation surface needs a bounded fix.
**Do not read:** Instagram, AI recipe generation/repair, browser-fleet plans, billing or archive.

**Files and precedents.**

```text
apps/core-api/src/extraction/recipes/tukansafir.recipe.json   known category-derived destination defect
apps/core-api/src/extraction/recipes/mahbantour.recipe.json   known breadcrumb-derived destination defect
apps/core-api/src/extraction/recipes/namigasht.recipe.json    validated multi-option reference
apps/core-api/src/extraction/recipe/recipe.service.ts         active version, draft and activation boundary
apps/core-api/src/extraction/executor/recipe-executor.ts      traversal, pagination and failure accounting
apps/core-api/src/extraction/executor/recipe-executor.spec.ts stored-fixture executor checks
apps/core-api/src/extraction/validation/validation.service.ts M3 validation/regression and sample storage
apps/core-api/src/extraction/validation/validation.comparator.ts existing comparison rules
apps/core-api/src/extraction/tools/validate-recipe.ts          narrow validation entry
apps/core-api/src/tour/tour.sink.ts                           source updates and safe absence reconciliation
apps/core-api/src/tour/tour.sink.spec.ts                      incomplete/two-miss regression precedent
apps/pwa/src/app/[locale]/dashboard/crawler/crawler.component.recipes-modal.tsx existing author/validate/activate UX
```

**Task-specific invariants.**

- Destination is the actual tour destination, not a site's broad product category.
  Missing evidence remains unknown; do not fix the comparison gate to accept wrong data.
- A checked-in recipe is not proof of the currently active database recipe version.
  Validate a new version before activation and retain the prior version for rollback.
- Only complete traversal can count a missing tour toward removal; pagination/fetch
  failures must not masquerade as a complete small catalogue.

## 1. Outcome

Operators can approve the first launch sources with evidence that destinations and tour
facts match the source and that the crawler reached the full catalogue. The two recorded
destination defects are corrected before affected inventory is refreshed.

## 2. Evidence and reason

The current state records failed destination validation for tukansafir and mahbantour.
Their sample recipes still read `.product_meta .posted_in a` and breadcrumb JSON-LD
respectively. The executor implements pagination, but the state explicitly records no
real paginating-pilot proof. M3 validation UI, regression replay, recipe versioning,
agency health monitoring and changes-only history are already built.

This is an inspection of current code/state, not a fresh accuracy claim about a live site
or an assumption that its current DOM matches the old sample.

## 3. Decided behavior

- Inspect the actual approved launch target, current source pages and active recipe
  versions before changing selectors. Correct the two destination rules using explicit
  detail-page evidence; use the existing DSL/transforms. Update checked-in examples and
  validate new persisted versions rather than silently overwriting an active version.
- Cover domestic and international examples, broad-category traps and missing destination
  evidence in stored regression samples. Check existing numeric/date/currency/price-basis,
  hotel-option and capacity cases touched by the corrected recipe; preserve unknowns and
  agency-confirmed capacity. Do not turn a destination correction into new extraction scope.
- Prove coverage on one consented launch source with at least two real listing pages.
  Record the reviewed entry/category/page URLs, expected detail identities, pages reached,
  duplicate/cycle handling and traversal-completeness result against the source. A
  first-page-only or synthetic-only run cannot satisfy the live pagination acceptance.
- Exercise empty final pages, missing next links, repeated links, URL/depth/page limits
  and a failed middle page using stored fixtures. Fix a bounded executor defect only if
  this proof exposes it; maintain the current definition of incomplete traversal.
- Run the existing validate/regression workflow and keep accepted samples with the recipe.
  Activate only a passing version. Then refresh only the affected authorized target's
  inventory through the existing crawl/sink path so corrected destination provenance and
  resolution replace the prior error. Do not backfill location IDs from wrong old text.
- Record a concise source-acceptance checklist in the owning engine: current consent and
  target/version, reviewed coverage, representative field accuracy, image reachability,
  observed duration and known unsupported facts. Keep each source's operational evidence
  with its existing recipe/sample/validation records; do not create a duplicate site registry.
- A source that cannot meet coverage or accuracy remains unaccepted for launch. Report
  the precise limitation and retain the manual-tour fallback; do not enable browser/AI
  repair as an implicit remedy or claim that zero tours proves a site has no inventory.

## 4. Scope

**In:**

- Two destination corrections, representative regression samples, a real multi-page
  source proof and bounded coverage fixes needed to make that proof truthful.
- Existing recipe activation and targeted inventory refresh; no new crawler framework.

**Out:**

| Deferred | Why it stays out |
|---|---|
| AI recipe generation or automatic repair | A few curated launch sources can be verified with existing tooling |
| Browser-only or logged-in sources | Launch accepts HTTP-compatible consented sites first |
| Broad destination inference, dedup or new tour fields | Correct source evidence is the bounded defect |
| Scheduler recovery, freshness alerts and stale-public policy | Tasks 018 and 019 own those contracts |
| Mass activation/recrawl of unrelated agencies | Verification is scoped to authorized launch sources |

## 5. Decisions and blockers

None — this brief is decision-complete. Before each real source probe or inventory refresh,
identify its existing consented target and recipe version. If no consented launch source
actually paginates, retain that specific live-proof gap; do not replace it with invented
evidence or broaden collection without consent.

## 6. Verification bar

- Both corrected sources pass existing destination comparisons on the selected examples,
  including category-trap and unknown cases. Known correct currencies/options/capacity do
  not regress; comparison thresholds are not weakened to get a pass.
- The new recipe version can be validated, activated and rolled back through the existing
  API/UI. A file-only change is not reported as changing the deployed active recipe.
- A real multi-page source yields the reviewed detail-ID set across all selected pages;
  duplicates/cycles are bounded and the final normal end is complete.
- Fixture failures/limits produce incomplete traversal, preserving unseen inventory.
  Two distinct complete misses still retire an absent tour; a later sighting reactivates it.
- Corrected source text reaches affected inventory and destination resolution through the
  normal scoped sink; unrelated agencies/manual tours and capacity confirmations survive.
- State the scope and date of live evidence. If only fixtures or saved HTML were used,
  report the live-proof criterion as outstanding rather than claiming production accuracy.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Source acceptance or completeness semantics | Engine §4 / Launch reliability contracts |
| Pilot defects or pagination proof are resolved | `docs/e1-state.md` Validation state / Next E1 work |
| E1-14 completion or launch-source scope changes | `docs/product/mvp.md` E1-14 |
