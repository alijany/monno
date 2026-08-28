# Task — Give agencies one truthful tour and website-sync overview

**Written:** 2026-08-28 · **Product backlog:** E4-4 in `docs/product/mvp.md`
**Depends on:** `2026-08-28-crawled-tour-lifecycle.md` landed
**Source:** Founder-approved dashboard/crawl-insight review on 2026-08-28

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `docs/engine/e4-agency-shell.md` §§2.4 and 2.7; the
completed lifecycle brief's changed contract; and the agency/tour/crawler files named below.
**Do not read:** crawler debug screenshots or resource metrics, recipe authoring/validation,
public-page rendering, dashboard TSX, notifications, Instagram/publishing, or
`docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/agency/agency.me.controller.ts
apps/core-api/src/agency/dtos/agency-me.dto.ts
  agency-scoped read boundary and existing website projection
apps/core-api/src/agency/agency.service.ts
  channel tour count, target population and schedule-stop precedents
apps/core-api/src/tour/tour.service.ts
apps/core-api/src/tour/tour.visibility.ts
  operational views and authoritative public eligibility
apps/core-api/src/crawler/jobs/crawl-job.service.ts
apps/core-api/src/crawler/jobs/crawl-job.entity.ts
  latest persisted attempt and normalized run result
apps/core-api/src/crawler/scheduling/crawl-schedule.service.ts
  enabled/next-run projection precedent
```

**Task-specific invariants.**

- The caller's agency comes only from the agency context; the endpoint never accepts an
  agency id and never exposes another target, schedule or job.
- “Public now” must count the exact same rows as `publicVisibilityWhere()`. “Ready after
  approval” applies the tour-level portion of that rule without pretending a pending or
  suspended agency is public.
- Website-sync errors are mapped to a bounded agency-facing state. Raw errors, recipe
  health, selectors, target ids, job ids and internal operator notes never cross this DTO.
- Counts may overlap where their labels say so: “needs attention” is a quality subset, not
  an alternative to website/manual source counts.

## 1. Outcome

One agency-scoped request answers how many tours are ready or publicly listed, which source
they came from, whether any need completion or source confirmation, and whether automatic
website reading is healthy. The dashboard can render an honest overview without issuing
several filtered list requests or inferring crawler state in the browser.

## 2. Evidence and reason

**[OBSERVED]** `/agencies/me` currently returns only `lastCrawledAt` from the target's last
successful completion and a lifetime count of tours attached to the website channel. A
newer failed attempt is invisible and the count includes no public/active/quality meaning.

**[OBSERVED]** `/tours/me` can answer one filtered operational view at a time. Calling it
repeatedly for dashboard counts would duplicate query work and still would not supply the
latest crawl attempt or schedule state.

**[OBSERVED]** crawl jobs already persist status, timestamps and the normalized result
counters completed by the lifecycle brief; schedules already compute `nextRunAt`.

## 3. Decided behavior

1. Add read-only `GET /agencies/me/overview`, protected by the existing agency context with
   no write capability requirement. Before an agency exists it returns the ordinary empty
   setup shape rather than an error.
2. Return this stable agency-facing contract (names may follow nearby DTO conventions but
   meanings may not change):

   ```ts
   {
     agencyStatus: 'pending' | 'active' | 'suspended' | null,
     tours: {
       readyForListing: number,
       publiclyListed: number,
       needsAttention: number,
       fromWebsite: number,
       manual: number,
       awaitingSourceConfirmation: number
     },
     websiteSync: null | {
       state: 'awaiting_setup' | 'paused' | 'never_run' |
              'queued' | 'running' | 'healthy' | 'failed',
       pauseReason?: 'consent' | 'agency' | 'operations',
       lastAttemptAt?: string,
       lastSuccessfulAt?: string,
       nextRunAt?: string,
       latestResult?: {
         found: number,
         created: number,
         updated: number,
         unchanged: number,
         rejected: number,
         candidateRemoved: number,
         removed: number,
         reactivated: number
       }
     }
   }
   ```
3. Count `readyForListing` from non-departed active/candidate tours regardless of agency
   activation; count `publiclyListed` from the complete shared public rule. `fromWebsite`
   and `manual` partition `readyForListing`. `needsAttention` uses the same missing
   date/price/image definition as `MyTour.qualityIssues` and
   `awaitingSourceConfirmation` counts candidates.
4. Derive website state in this priority: no website → `null`; unlinked/review work →
   `awaiting_setup`; consent off, agency suspended or schedule disabled → `paused` with a
   bounded reason; latest queued/running attempt → that live state; latest failed attempt →
   `failed`; linked with no attempt → `never_run`; latest completed → `healthy`.
5. `lastAttemptAt` describes the latest job even if it failed; `lastSuccessfulAt` remains
   the target's completed-crawl timestamp. Include `nextRunAt` only for an enabled schedule.
   Include result counters only for the latest completed job.
6. Perform bounded aggregate queries rather than loading all tour entities. Keep latest-job
   and schedule lookup scoped to the website channel's target.

## 4. Scope

**In:**

- Agency-scoped overview controller/service/DTO, aggregate tour counts, latest sync state,
  focused authorization and state coverage.
- API documentation/types needed by the dependent PWA brief.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Dashboard or website-card presentation | Owned by the dependent PWA brief. |
| Raw crawler health/failure detail | It is operator-only and not required for the agency's decision. |
| Crawl history beyond the latest attempt | The first useful slice answers current state; history needs a separate proven user job. |
| Run-now, retry or schedule editing | Agencies do not operate crawler infrastructure in current scope. |
| Notifications for every crawl | Persistent overview is intentionally quieter and more useful. |
| Lead, booking or traffic analytics | No supporting event/attribution contract exists in this feature. |

## 5. Decisions and blockers

None — this brief is decision-complete once its lifecycle dependency has landed.

## 6. Verification bar

- `pnpm --filter core-api lint` passes and focused overview tests pass.
- A caller without an agency receives zero counts, `agencyStatus: null` and
  `websiteSync: null`; a caller cannot name or infer another agency's target/job.
- An active agency's `publiclyListed` count equals `GET /public/tours` for that agency's
  eligible rows in fixtures; pending/suspended agencies return zero public and preserve the
  same `readyForListing` count.
- Website/manual counts partition ready tours, attention matches the existing quality rule,
  and one candidate increments `awaitingSourceConfirmation` while remaining ready/public
  according to the lifecycle contract.
- Fixtures prove every sync state, including an old successful crawl followed by a newer
  failed attempt: the response says `failed`, retains the older `lastSuccessfulAt`, and
  never returns the raw failure string.
- A completed result exposes separate unchanged/rejected/removal/reactivation counters; a
  failed or running result does not fabricate them.
- Query inspection or bounded repository mocks prove the endpoint does not load every tour
  row or search jobs outside the caller's target.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e4-agency-shell.md` — front-door overview read model and agency-safe sync states. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | `docs/product/mvp.md` E4-4 only if the overview becomes part of its stable requirement. |
