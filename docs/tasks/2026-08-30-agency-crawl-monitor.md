# Task — Monitor crawl health by agency

**Written:** 2026-08-30 · **Product backlog:** E1-13 in `docs/product/mvp.md`
**Depends on:** nothing
**Source:** Founder-approved crawler-monitoring request and UX/code audit on 2026-08-30

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `apps/pwa/AGENTS.md`; `apps/pwa/DESIGN_LANGUAGE.md`
sections "Dashboard surfaces", "Shared component and state contracts", and "Localization,
RTL, and responsiveness"; `docs/crawler/lightweight-deployment-profile.md`;
`docs/crawler/architecture/crawler-lifecycle.md`; `docs/engine/e1-extraction-engine.md`
sections 4–5; and the files below. **Do not read:** removed crawler resource metrics,
Camoufox/browser-control implementation, `docs/archive/`, M4 recipe generation, M5 repair
or escalation orchestration, or public/agency-owned tour presentation.

**Files and precedents.**

```text
apps/core-api/src/crawler/jobs/crawl-job.entity.ts
  persisted run counters, structured health, timestamps and debug trace
apps/core-api/src/crawler/jobs/crawl-job.service.ts
apps/core-api/src/crawler/jobs/crawl-job.controller.ts
apps/core-api/src/crawler/jobs/dtos/crawl-job.dto.ts
  paged admin run history and filtering boundary
apps/core-api/src/agency/agency.overview.service.ts
apps/core-api/src/agency/dtos/agency-overview.dto.ts
  precedent for joining agency/channel/target/schedule/job facts into one honest state
apps/core-api/src/agency/agency-channel.entity.ts
  authoritative target-to-agency link
apps/pwa/src/app/[locale]/dashboard/crawler/page.tsx
apps/pwa/src/app/[locale]/dashboard/crawler/crawler.component.job-list.tsx
apps/pwa/src/app/[locale]/dashboard/crawler/crawler.component.status-pill.tsx
  current operator surface, recent-run limitation and domain status presentation
apps/pwa/src/app/[locale]/dashboard/dashboard.component.tour-overview.tsx
  existing agency sync wording, relative-time and crawl-result presentation precedent
apps/pwa/src/ui/molecules/dataView/ui.data-view.tsx
apps/pwa/src/ui/molecules/tabs/
  async-state and familiar tab precedents
```

**Task-specific invariants.**

- This is crawl-process observability, not host/container/resource monitoring. Keep the
  lightweight deployment profile's removed system-health tab, resource gauges, metrics
  endpoints and browser controls absent.
- `COMPLETED` means the worker finished; it does not by itself mean the crawl was healthy.
  Health must also read `stats.health.traversal`, typed failures and rejected items.
- A decrease in `found` from an incomplete traversal is not evidence that tours disappeared.
  Present the value but mark the comparison unreliable; never style it as a confirmed loss.
- `candidateRemoved` means missing once and still public. Do not label it removed.
- Do not expose raw recipe selectors, snapshots, internal IDs or unbounded exception text in
  the overview list. Bounded operator diagnostics belong in run detail.

## 1. Outcome

An admin opens the crawler dashboard and can immediately identify which agencies are
healthy, running, never tested or need attention; compare each agency's recent tour volume;
and drill into a run to understand its lifecycle, inventory effects, traversal completeness,
field quality and recoverable failure. The flat latest-ten-jobs feed becomes an agency-first
monitor while website setup and controls remain available in their existing tab.

## 2. Evidence and reason

**[OBSERVED]** `JobList` fetches only the latest ten jobs across all targets and renders the
target name, creation time, `found`, `created` and job status. It cannot answer which agency
owns a target, whether a completed run covered the whole site, why it is unhealthy, what
changed beyond creation, or whether volume is trending.

**[OBSERVED]** `CrawlJobStats` already persists `created`, `updated`, `unchanged`, `rejected`,
`candidateRemoved`, `removed`, `reactivated` and `CrawlRunHealthReport`. The report contains
page counts, traversal completeness/reasons, per-field fill rates and typed failures. The
highest-value first monitoring slice therefore needs an aggregation/read model and better
presentation, not a replacement metrics stack.

**[OBSERVED]** the agency-to-target relation is authoritative through
`AgencyChannelEntity.crawlTarget`; `AgencyOverviewService` already demonstrates how target,
schedule and latest-job facts become one user-meaningful sync answer. The admin monitor can
reuse that ownership seam without adding `agencyId` to `CrawlTargetEntity`.

**[OBSERVED]** a crawl job has `created_at`, `startedAt` and `finishedAt`, so its queue → run →
finish lifecycle can be shown now. The current debug modal is optional and only available
for debug-mode runs; it is not a substitute for ordinary run detail.

**[HYPOTHESIS]** during early agency onboarding, a ranked agency health queue and a short
volume trend will reduce the time needed to notice silent partial crawls. Validate this with
operator task walkthroughs and time-to-identification; do not report it as proven impact.

## 3. Decided behavior

1. Keep the crawler page's `Websites` tab and its run/schedule/recipe actions. Replace the
   flat `Recent runs` tab with `Monitoring`; do not add a third top-level tab.
2. Add admin-only monitoring reads under the crawler module:
   - a paged agency summary supporting search by agency/host and a health filter;
   - one agency detail containing its website/target/schedule summary and the latest 20 jobs;
   - one job detail containing its bounded error/debug availability, all counters and
     structured health.
   Resolve ownership through the website channel's crawl target and return no agency-owned
   secrets, recipe bodies, raw tour payloads or screenshots in list responses.
3. Give each configured agency one operational health state with this precedence:
   - `running` when its newest job is pending, queued or running;
   - `failed` when its newest attempted job failed;
   - `warning` when its newest completed job has no health report, incomplete traversal,
     one or more typed health failures, or rejected items;
   - `healthy` when its newest completed job has a report, complete traversal, no typed
     failures and zero rejected items;
   - `never_run` when no non-canceled attempt exists.
   Keep schedule state (`scheduled`/`paused`) separate from health. A canceled job appears in
   history but does not replace the agency's last attempted health verdict.
4. The Monitoring overview starts with compact counts for `needs attention`
   (`failed + warning`), `running`, `healthy` and `never run`, followed by filters and an
   agency row list. Default order is attention first, then running, then oldest successful
   crawl; ties use agency name. Each row shows agency name, source host, health, schedule,
   last attempt, last success, next run, latest `found`, and the change from the previous
   completed run.
5. Compute volume change from consecutive completed jobs' `stats.found`; show increase,
   decrease or unchanged with locale-formatted signed numbers. If either point lacks a
   structured complete traversal, label the comparison `incomplete data` and use neutral
   styling. Missing history renders `no comparison yet`, never zero change.
6. Selecting an agency opens a localized route under
   `/dashboard/crawler/agencies/[agencyId]`, preserving filter/page state in the back link.
   Its header answers current health, source, schedule and next run. Below it, a compact
   ten-completed-run volume trend and a paged/initial-20 run timeline share one result panel.
   Build the trend with existing code and semantic tokens; do not add a chart dependency.
   The same numeric values and incomplete points must be available as text, not conveyed by
   line shape or color alone.
7. Each run row shows status, start/finish/duration, all inventory counters and whether
   traversal was complete. Expanding it shows a vertical lifecycle (`queued` from
   `created_at`, `started`, then `completed`/`failed`/`canceled`), pages fetched/failed,
   incomplete reasons, typed failures and fields that either have transform failures or a
   fill rate below 100%. Full debug trace remains behind the existing debug action when it
   exists.
8. Use calm operator copy: `needs attention`, not `broken`; `missing once`, not `removed`;
   `completed with warnings`, not `successful`, when the worker completed but health did not.
   Errors say what was observed and the available next action (`run again`, `open debug`, or
   `review recipe`) without exposing a raw stack trace.
9. Poll only while a visible agency or run is in flight, then revalidate summary and detail
   when it settles. Manual refresh remains available. Use `DataView` for each async
   collection and distinct copy for no configured agencies, no matching filters, no runs and
   load failure.
10. Render the overview and detail as dense row lists that reflow on narrow screens; keep
    trend, status and primary diagnosis before secondary field detail. All strings, dates,
    durations and numbers are localized for `fa` and `en`, including RTL/LTR mixed hosts.

## 4. Scope

**In:**

- Admin monitoring aggregation/API contracts over existing channel, target, schedule and job
  data, with focused query/service coverage.
- Agency-first crawler overview, health/search filters, summary counts and volume comparison.
- Agency detail route, accessible volume trend, run lifecycle/detail disclosure and link to
  the existing debug trace.
- Persian-first catalog keys, English equivalents, RTL/responsive states and convergence of
  touched crawler UI with `DESIGN_LANGUAGE.md`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Per-tour crawl/change timeline | Existing tours store only current state; the dependent brief adds honest event history. |
| Automatic drift detection, alerts, AI repair or recipe rollback | M5 remains parked; this task helps a human inspect existing health evidence. |
| Host CPU/RAM, cAdvisor, queue infrastructure dashboards or browser availability | Explicitly removed by the lightweight deployment profile. |
| Agency-facing dashboard redesign | Agencies already receive a simplified own-site sync answer; this is an admin operating surface. |
| Cross-channel/Telegram monitoring | Current executable source is the linked website target. |
| New charting, telemetry or observability dependencies | The persisted job health and existing UI primitives are sufficient for this slice. |
| Bulk retry, cancel or repair actions | First release is diagnosis and navigation; actions keep their existing guarded surfaces. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- Focused backend tests prove the exact health precedence, canceled-job exclusion, agency
  ownership join, attention-first ordering, search/filter pagination and complete-versus-
  incomplete volume comparison. A target not linked to a website channel cannot leak into
  an agency result.
- API checks with an admin token return the summary, one agency detail and one job detail;
  a non-admin receives the existing authorization failure. List payloads contain no recipe
  spec, raw tour payload, snapshot, screenshot URL or unbounded stack trace.
- Seeded/fixture states visibly cover healthy, warning due to incomplete traversal, warning
  due to field/rejected evidence, failed, running, never-run, paused schedule, canceled
  history and missing health. A `COMPLETED` incomplete job never renders as healthy.
- At wide and 390px viewports in both `/fa/dashboard/crawler` and
  `/en/dashboard/crawler`, the operator can filter to attention, open an agency, read the
  volume values without color/shape, expand a run, understand its lifecycle and return with
  list state preserved. No control or required fact overflows or requires hover.
- Loading, no agencies, no filter matches, no runs, partial/missing health and request-error
  states remain in their content position with a working retry.
- While a fixture job is running, visible data polls; after it settles, the health summary,
  agency row and run detail update and polling stops.
- `pnpm --filter core-api lint` and `pnpm --filter pwa lint` pass with no unrelated auto-fix
  diff. Run focused backend tests for the new aggregation behavior and complete the browser
  snapshot/screenshot plus relevant API-request checks required by `apps/pwa/AGENTS.md`.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e1-extraction-engine.md` sections 4–5 and 9: operator health verdict and monitoring read model only. |
| Milestone status, blocker, or next step | `docs/e1-state.md` — E1-13 monitoring status/next step. |
| Product scope, priority, or gate | `docs/product/mvp.md` — E1-13 only if its approved scope or priority changes. |
