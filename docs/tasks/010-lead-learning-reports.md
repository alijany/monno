# Task — Show manual handling and public-request evidence to agencies and the platform

**Written:** 2026-10-01 · **Product backlog:** E4-5 / E3-1 / E3-3 (`docs/product/mvp.md`)
**Revised:** 2026-10-30 — first-launch reporting has no Instagram dependency.
**Depends on:** the implemented lead workspace and follow-up (`apps/core-api/src/lead/`; engine §Manual lead workspace implementation), `021-traveler-tour-requests.md` and their shared
manual lead/activity prerequisites
**Source:** Founder decision, 2026-10-01: handling and learning metrics for agencies and our
team; approved 2026-10-30 launch revision includes manual leads and public traveler requests.

## 0. Working set

**Read:** both app guides; PWA shared/dashboard design contracts; engine §2026-10 learning
phase, First-launch measurement and Deferred measurement; the landed manual lead activity
and public-request submission/decision contracts from tasks 007, 009 and 021.
**Do not read:** Meta Insights, Instagram send internals, billing, AI evaluations, employee
ranking or external analytics provider setup.

**Files and precedents.**

```text
apps/core-api/src/lead/                                      landed manual records and aggregate queries
apps/core-api/src/agency-inquiry/agency-inquiry.admin.controller.ts  separate platform-admin guard precedent
apps/pwa/src/app/[locale]/dashboard/leads/                   agency report tab and workload drill-down
apps/pwa/src/app/[locale]/dashboard/lead-learning/           admin report surface
apps/pwa/src/app/[locale]/dashboard/inquiries/page.tsx        admin entry precedent, not traveler intake
021-traveler-tour-requests.md                                landed request domain, timestamps and unique accepted-lead seam
```

**Task-specific invariants.**

- A click/contact intent, submitted traveler request, accepted request and lead are distinct
  facts. Count neither a request nor its acceptance again as a second lead creation.
- Staff acceptance is agency judgment; it does not prove a response, qualification or sale.
- Agency and admin reports share aggregates; admin access does not expose contact details,
  request messages, notes, transcripts or optional-field values.
- Missing evidence is unavailable, never zero latency or an inferred negative outcome.

## 1. Outcome

An agency sees incoming public requests, the leads it actually accepted or entered manually,
and the follow-up work still requiring attention. Platform staff see the same definitions
across agencies, so launch learning separates discovery activity, traveler demand and recorded
agency handling without needing a connected Instagram account.

## 2. Evidence and reason

The founder approved a no-Instagram launch with manual lead management and a traveler
request form. Task 007 supplies manual records, 009 supplies follow-up, and 021 supplies
separate request submission/decision evidence. Existing public phone/site links are
outbound actions; they do not establish contact completion or a customer identity.
Earlier plans for connected-response latency and detailed optional-information adoption
remain recorded under engine Deferred measurement; they are not first-launch requirements.

## 3. Decided behavior

- Add an agency report tab under `/dashboard/leads` and an admin-only report at
  `/dashboard/lead-learning`. Date range and source/capture method filter both; admin also
  selects agency. Default to the last 30 viewer-calendar days including today, with explicit
  UTC boundaries and `[from, to)` recorded-time ranges. Always show available observation
  coverage and distinguish no activity from an unavailable metric.
- Report separate period counts for public request submissions, accepted and rejected
  request decisions, manual lead creations, and `traveler_request` lead creations. Count
  each persisted request/decision and each lead once under the owning event identity;
  repeated submits/acceptance retries and reopening a lead do not create extra demand.
  Label period decisions as actions on requests, including older requests, rather than
  dividing them by submissions from a different cohort. No acceptance/conversion rate
  is needed in this first slice.
- Keep clicks/contact intents separate from submitted requests. The launch uses optional
  existing Clarity events for search/view/phone/site intent outside these domain reports;
  they are not persisted customer requests or an in-app funnel denominator. Do not add a
  click counter/provider here, derive clicks from request rows or make missing telemetry
  zero. Never claim an outbound click means a completed call, accepted lead or sale.
- Report manual staff-recorded responses, completed/rescheduled/cancelled next actions,
  distinct leads with recorded activity, and close/reopen actions. Separate staff reports
  from server-observed request/acceptance events. The current outcome labels may be
  summarized as agency-reported terms without standardizing them as won/lost/qualified.
- A separately labelled current snapshot shows pending incoming requests and open,
  unassigned, unavailable-owner and overdue leads. It remains current even when a past
  date range is selected; source/agency filters may narrow it, while dates do not imply
  reconstructed historical backlog. Submitted/rejected requests are not overdue leads.
- Source-at-creation is the original recorded source/capture method, not a later edited
  label. Persist non-content source/decision/actor/time facts prospectively through their
  owning commands. Show the observation start where history is incomplete; do not
  synthesize historical events from today's record state or copy readable messages into
  analytics payloads. Erased requests/leads and their readable labels are excluded.
- Use one aggregate service and authorization scope for both report surfaces. Agency
  drill-down opens its authorized request/lead lists. Admin sees aggregate agency/source/
  outcome labels and counts, never contact/note/request-message values or personal-data
  drill-down. Include all filtered counts' definitions and denominator/sample context
  wherever a displayed value actually requires them.
- Do not add first-response speed, sales conversion, billing or employee performance to
  this report. Submission time is known for public requests, but the launch has no
  observed customer-send channel. Acceptance time and time entered as "I responded" must
  not be relabelled as an observed first response. Keep original occurrence and recording
  times available for later separately scoped evidence-based analysis.

## 4. Scope

**In:**

- Shared bounded request/lead aggregates, agency/admin report surfaces, current-workload
  drill-down, source/evidence labels and observation-coverage states without Instagram.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Connected first-response latency/cohorts and cross-agency medians | Requires future attributable response evidence; engine preserves the contract |
| Optional-information adoption, edit/rename and outcome-coverage cohort analysis | Preserve source facts now; advanced learning views remain in engine Deferred measurement |
| Instagram, feature-interest or marketing attribution dashboards | Separate future activation and demand-signal work; do not mix product enquiries with traveler requests |
| Qualified-lead meter, billing, sales conversion and employee leaderboard | Neither request acceptance nor recorded outcomes prove these claims |
| New analytics provider, exports or configurable dashboards | Bounded reports use the landed domain history |

## 5. Decisions and blockers

Product choices are resolved by the 2026-10-30 revision. Manual follow-up history is
implemented (2026-11-11). Task 021 landed (2026-11-11): `TravelerRequestTransitionEntity`
records `received`/`accepted`/`rejected`/`restored` with immutable time, actor and reject
reason; an accepted request links exactly one lead whose `created` activity carries
`captureMethod=traveler_request` and `travelerRequestId` (engine E7 §Traveler requests
implementation). Instagram capture, Meta approval and the inbox are not
prerequisites. Missing older facts are shown as unavailable; they are never backfilled.

## 6. Verification bar

- A deterministic fixture includes manual leads, pending public requests, accepted/rejected
  requests, a duplicate submit, retried acceptance, one request's linked lead, an older
  request decided in the period, reassignment, overdue work, close/reopen and erased data.
  Assert exact separate demand, decision, creation and workload counts. A request and its
  accepted lead never double-count as two lead creations.
- Period ranges include `from` and exclude `to`. Editing source or outcome and reopening
  a lead does not rewrite creation/decision history. A decision on an older request is
  labelled period activity rather than an acceptance rate against new submissions.
- Manual/public-request data alone yields a complete first-launch report with Instagram
  disabled. Absent referral telemetry is not used as an in-app denominator. Missing
  response evidence stays unavailable; it cannot appear as zero latency, confirmed
  contact or a sales conversion.
- Agency A cannot query agency B. Admin counts match agency counts at identical scope
  and contain no contact, message, note or optional-field values. Erased content and
  titles cannot leak through the report or workload drill-down.
- Render both roles at 390px/fa and 1280px/en with empty, incomplete-history and populated
  states, and verify corresponding scoped APIs. No Instagram call or external analytics
  dependency is required to exercise the complete report.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Count/evidence/coverage definition changes | Engine First-launch measurement; public-request intake contract in `docs/engine/e7-public-site.md` |
| First-launch reports become available | `docs/e2-state.md` What exists / E2-M4 |
| A later pilot establishes qualification or revives advanced views | `docs/product/mvp.md` E2-3 / E3-5 and engine Deferred measurement; separate brief |
