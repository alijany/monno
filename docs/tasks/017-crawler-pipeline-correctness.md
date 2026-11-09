# Task — Verify and correct the existing HTTP crawl pipeline for Iranian and foreign sources

**Written:** 2026-10-30 · **Product backlog:** E1-14 (`docs/product/mvp.md`)
**Revised:** 2026-11-08 — generic process correctness replaces pilot-source cleanup.
**Depends on:** existing HTTP recipe/provider, validation/versioning and tour sink
**Source:** Founder correction: the current crawler and its workflow must work correctly
for Iranian and foreign sources; individual source recipes can improve incrementally.

## 0. Working set

**Read:** backend app guide; `docs/e1-state.md` Implemented contract; engine §4 and
§Launch reliability contracts / Existing HTTP pipeline correctness; current recipe,
validation and sink contracts. Read frontend guidance only if a demonstrated existing
workflow defect requires a bounded UI correction.
**Do not read:** pilot onboarding histories, Instagram transport, AI recipe generation/
repair, browser-fleet plans, billing or archive. No pilot recipe is the acceptance target.

**Files and precedents.**

```text
apps/core-api/src/extraction/extraction.module.ts            current plain HttpModule wiring
apps/core-api/src/extraction/extraction.registration.ts      registered agency-site provider/sink path
apps/core-api/src/extraction/recipe/recipe.schema.ts         existing supported DSL and validation
apps/core-api/src/extraction/recipe/recipe.service.ts        createDraft / activate / getActiveForTarget
apps/core-api/src/extraction/executor/recipe-crawler.provider.ts active recipe and HTTP/executor/health seam
apps/core-api/src/crawler/providers/cheerio/cheerio-fetch.helper.ts real HTML/binary fetch, timeout and retries
apps/core-api/src/extraction/executor/recipe-executor.ts     final page URL, traversal, identities and field health
apps/core-api/src/extraction/executor/recipe-executor.spec.ts existing completeness tests, not a full pipeline proof
apps/core-api/src/extraction/transforms/transform.library.ts number/currency/calendar/URL normalization
apps/core-api/src/extraction/validation/validation.service.ts saved-sample regression and validation workflow
apps/core-api/src/extraction/validation/validation.comparator.ts existing field comparison, not a gate to weaken
apps/core-api/src/extraction/provisioning/agency-website-setup.service.spec.ts configured-target workflow precedent
apps/core-api/src/tour/tour.sink.ts                          normal scoped persistence and safe reconciliation
apps/core-api/src/tour/tour.sink.spec.ts                     ownership, incomplete runs and lifecycle checks
apps/core-api/src/tour/tour.image-mirror.service.ts          existing bounded gallery fetch/reuse behavior
```

**Task-specific invariants.**

- Iranian/foreign refers to source sites, not merely domestic versus overseas destinations
  on a Persian page. One supported pipeline handles both; no per-country engine is added.
- Source selectors and source facts belong to the recipe. Shared transport/executor/
  transform/workflow defects must be fixed at the shared layer, not patched in pilot recipes.
- A partial/blocked/invalid result never becomes proof of absence or an invented amount,
  date, destination, capacity or complete catalogue. Unknown remains explicit.
- Expected numeric/date results are independently specified. The validation comparator
  reuses extraction transforms, so agreement between them cannot by itself prove correctness.

## 1. Outcome

The existing configured-target → active recipe → HTTP traversal/extraction → health →
scoped tour persistence process has reproducible correctness evidence for representative
Iranian and foreign HTTP sources. Shared defects exposed by that evidence are corrected.
No particular commercial site, pilot recipe or live catalogue must be repaired to finish.

## 2. Evidence and reason

[OBSERVED — code] `CheerioFetchClient.fetch` returns the requested URL even after an HTTP
redirect; the executor uses the returned final URL to resolve subsequent links, identity
and image URLs. `parsePrice` deletes every nondigit, so a supported USD price such as
`$1,234.56` becomes `123456`. `parseDate` bounds the day at 31 but lets calendar constructors
roll an impossible date into another day. These are shared-path problems rather than
source-selector defects. Existing executor tests cover completeness boundaries and the
sink has reconciliation tests, but those alone do not verify the provider/fetch/transform
seams or the full configured workflow.

Extraction imports the ordinary `HttpModule`; it does not use Instagram's proxy module.
The current HTTP path supports Persian/Arabic/ASCII digits, named Jalali/Gregorian date
transforms and known currency/unit fields. This scope proves that implemented surface;
it does not promise every foreign locale, network route or JavaScript-only website.
No new live accuracy or network-reachability claim has been established in this review.

## 3. Decided behavior

- Build a small deterministic reference corpus representing an Iranian/Persian source
  and a foreign/English source, with explicit recipes and manually reviewed expected
  items/health. Exercise the real fetch/provider/executor boundaries through a local HTTP
  fixture server or equivalent controlled transport, not only a stubbed executor result.
  Source identities/content and expected outcomes must be stated; synthetic/saved pages
  are not labelled current live-site evidence. No new permanent third-party integration.
- Correct final-response URL propagation for HTML and binary reads. Resolve relative
  detail/pagination/image links and URL identities against the actual final page URL.
  Preserve the existing navigation allow/same-site rules and bounded redirect/fetch
  behavior; a redirect does not silently license a new off-site traversal policy.
  Cover canonical/trailing-slash changes consistently in runtime and saved-page regression.
- Make existing amount transforms preserve an unambiguous single decimal amount and
  existing grouped integers. Cover Persian/Arabic/ASCII digits, supported separators,
  IRT/IRR and currently recognized foreign currencies. Validate separator/grouping syntax;
  an ambiguous/multiple/range amount or unsupported numeric convention must become
  unknown/invalid instead of concatenated digits or a guessed currency conversion.
  Do not build a universal locale parser or infer locale from a country's domain.
- Validate calendar dates against the requested supported calendar, including impossible
  month/day and leap-year cases, before accepting the result. Preserve valid Jalali and
  Gregorian examples and return unknown/invalid rather than a rolled-over date. Keep
  source raw text available and do not translate or infer missing calendar facts.
- Verify bounded relative/absolute navigation, genuine multi-page traversal, duplicate/
  cyclic links, stable identities, JSON-LD/CSS field paths, option-specific prices/units
  and missing-field reporting on the reference corpus. A failed intermediate page,
  failed detection or URL/depth/page limit is incomplete. A normal pagination end is
  complete; missing optional data is not an invented traversal failure.
- Exercise the current HTTP timeout/transient retry behavior and representative 403/429/
  5xx/error paths, including binary-image failure. Keep transport failure distinct from
  parsing/recipe failure and from a genuinely empty source. Do not introduce whole-run
  retries here or force domestic/foreign crawler requests through the Meta proxy.
- Verify the existing recipe workflow: invalid specifications are refused; a configured
  target runs its own active version; validation/regression uses the stored samples;
  activation/rollback selects the intended version. Use isolated test state and supplied
  ground-truth fixtures/mocks, not paid AI calls or activation of real agency recipes.
- Pass representative extracted items and complete/incomplete health into the normal sink
  path with isolated repositories/fixtures. Assert agency/channel boundaries, stable
  identities/options, correct unknown/unit values, preserved manually confirmed capacity
  and prior gallery on image failure. Reuse current safe-removal tests; no new job-claim,
  scheduling, restart or freshness policy belongs to this task.
- Correct only demonstrated shared-path/workflow defects required by these scenarios.
  Reuse existing helpers/services and add meaningful cross-boundary tests at the missing
  seams. Record what is supported and what remains a per-source configuration or network
  limitation. Leave named pilot selector tuning, bulk revalidation and inventory refresh
  outside the acceptance bar.

## 4. Scope

**In:**

- Shared HTTP/redirect, supported normalization and configured recipe/provider/sink
  correctness; a reusable Iranian/foreign reference corpus and focused workflow tests.
- Bounded corrections to existing code exposed by those cases. No replacement framework.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Fixing tukansafir/mahbantour or another named site's selectors | Source maintenance can be scheduled when that source is used |
| Mandatory live pilot, full-source acceptance, destination backfill or production recrawl | This task proves the generic process, not today's content on particular sites |
| New calendars/currencies/locales, heuristic destination inference or cross-agency matching | Validate the already supported contract without inventing facts |
| New browser/login/anti-bot engines or geography-based proxy routing | These are capabilities beyond the current HTTP path |
| Distributed claims, worker leases, queue/restart recovery | Task 018 owns execution reliability |
| Observation deadlines, stale UI and overdue alerts | Task 019 owns freshness |

## 5. Decisions and blockers

None — this revised scope is decision-complete. It does not depend on a named pilot,
a consented live pagination site, external credentials or tasks 018/019. Later live-source
verification remains necessary before claiming that source's current production accuracy;
it is not substituted for the generic pipeline acceptance evidence here.

## 6. Verification bar

- The two reference sources use the same implemented pipeline and yield their reviewed
  expected identities, option facts, units and complete traversal. The foreign case is
  not just an international destination copied from an Iranian pilot.
- Assert expected amounts/dates from independently reviewed literals; an extraction result
  compared only to the same transform applied to ground truth cannot satisfy this bar.
- Redirected pages with relative detail/next/image URLs use the final URL; fetch and
  provider integration is exercised, not merely mocked to return a pre-corrected URL.
- Grouped integer and unambiguous decimal prices retain their actual values; ranges,
  conflicting separators and unsupported formats do not concatenate or guess. Valid
  Jalali/Gregorian dates remain correct; impossible/leap-invalid dates remain unknown.
- Failed/blocked fetches, exhausted page retries, cyclic links and traversal limits give
  bounded truthful health. Incomplete runs preserve unseen inventory; the existing two
  distinct complete misses and later reactivation semantics still hold.
- Draft validation, active-version selection, isolated activation/rollback and saved-sample
  regression are exercised. No real source is activated, rewritten or recrawled to pass.
- Normal sink integration preserves ownership, stable option identity, agency-confirmed
  capacity and prior media on fetch failure. Existing traversal/sink regressions and new
  shared-path tests pass through targeted backend commands; no repository-suite claim.
- Report exactly which fixture/service boundaries ran and which network/source assumptions
  remain untested. The code change is not a claim of live reachability for every Iranian
  or foreign site. Run the app's normal lint if implementation changes TypeScript.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Shared HTTP/extraction or supported-format contract changes | Engine §Launch reliability contracts / Existing HTTP pipeline correctness |
| Generic pipeline gaps are resolved | `docs/e1-state.md` E1-14 / Next E1 work |
| Scope or launch gate changes | `docs/product/mvp.md` E1-14 and current crawl increment |
| A particular source is separately corrected later | Its existing recipe/sample evidence and E1 validation state; do not claim 017 fixed it |
