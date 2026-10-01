# Task — Show handling evidence to agencies and the platform team

**Written:** 2026-10-01 · **Product backlog:** E4-5 / E3-1 / E3-3 (`docs/product/mvp.md`)
**Depends on:** `2026-10-01-lead-follow-up.md` and its capture/ownership prerequisites
**Source:** Founder decision, 2026-10-01: handling and learning metrics must be usable by
both agencies and our team while qualification remains undefined.

## 0. Working set

**Read:** both app guides; PWA shared/dashboard design contracts; engine §2026-10 learning
phase, Measurement and interpretation; the landed lead activity/response/source APIs.
**Do not read:** Meta Insights, billing, AI evaluations, employee ranking or external
analytics provider setup.

**Files and precedents.**

```text
apps/core-api/src/lead/                                      owning aggregate service and agency endpoints
apps/core-api/src/engagement/message.entity.ts               confirmed send/source timestamp evidence
apps/core-api/src/agency-inquiry/agency-inquiry.admin.controller.ts  separate platform-admin route guard
apps/pwa/src/app/[locale]/dashboard/leads/                   agency report tab
apps/pwa/src/app/[locale]/dashboard/lead-learning/           new admin report surface
apps/pwa/src/app/[locale]/dashboard/inquiries/page.tsx        admin entry precedent
```

**Task-specific invariants.**

- Lead capture counts staff-selected matters, not unique people, all incoming demand,
  qualified customers or billable units. No universal sales/quality taxonomy is inferred.
- Agency and admin reports call the same aggregate logic. Admin scope does not mean
  exposing contact details, transcripts or note/field values.
- Missing evidence is not zero latency or a negative result; coverage is part of the metric.

## 1. Outcome

An agency sees its current follow-up workload and recorded handling over time. Platform
staff can compare the same structural evidence by agency and inspect the labels/field
names agencies choose, with enough context to plan qualitative follow-up rather than
mistaking optional data or raw counts for a qualification definition.

## 2. Evidence and reason

The founder explicitly rejected a preset qualified-lead definition for this phase.
The three prerequisite slices capture the source, actor, timing and history needed for
honest reporting. The earlier E3-5 billing counter cannot answer this learning question.

## 3. Decided behavior

- Provide an agency report tab under `/dashboard/leads` and a separate admin-only report
  at `/dashboard/lead-learning`. Filters are date range and source, plus agency on the
  admin surface. Default to the last 30 viewer-calendar days, including today; send
  explicit UTC boundaries. An empty result is meaningful and all ratios show denominators.
- Use a half-open recorded-time range `[from, to)` for period activity. Report lead
  creations by capture method/source and distinct leads acted on. Source on creation is
  the then-recorded source, not silently rewritten by a later edit. Repeated response,
  close or reopen activity must not inflate creation counts.
- A separate clearly labelled current snapshot reports open, unassigned, unavailable-owner
  and overdue work. It is current even if a historical period is selected; do not imply
  historical backlog reconstruction. Source filters may narrow it; the date filter does not.
- For leads created in the period, show first-response latency only for the earliest
  qualifying response explicitly linked to each matter with a known inbound anchor.
  Label it time to the first evidenced response, not complete knowledge of every contact.
  Show median, eligible sample size and unknown/excluded count; label this cohort as
  evaluated at report time. Separate observed panel evidence from staff-reported evidence.
  Retrospective source associations preserve original occurrence times; invalid pairs
  are excluded, not clamped. A manual lead without an evidenced inbound time has no latency.
- Report period next-action completed/rescheduled/cancelled counts, distinct leads with
  those actions, and close/reopen activity. Outcome coverage uses distinct leads with a
  close event recorded in the period: show how many had a label or note on their latest
  such close, with its raw label breakdown. Later edits/reopens do not rewrite that event's
  recorded coverage; corrections are separate activities. No universal conversion rate.
- Report optional-information adoption by staff-named field: count distinct leads currently
  carrying a non-empty value in the creation cohort, and period creation/edit/removal events.
  Group by normalized label within each agency; use Unicode normalization and trim only,
  with no inferred synonyms or cross-agency unification. Preserve field IDs through renames.
  These are recording/use signals, not evidence that the field is useful or necessary.
- Ensure the earlier activity contract contains the non-content source/label/coverage facts
  needed for these calculations; add missing facts prospectively. Do not backfill fictional
  events from current state. Display the available observation start when historical data
  cannot support a metric. Erased leads and associated readable labels are excluded.
- Admin aggregates expose source/outcome/field labels and counts but no values, message
  bodies, contacts or lead-level personal-data drill-down. Agency-only workload drill-down
  uses the existing authorized lead list. Compute combined medians from eligible samples,
  never by averaging per-agency medians.
- State in the report that manual capture selects a subset of demand, manual activity is
  self-reported, and outcomes reflect the agency's own words. No scored suitability,
  active work-time estimate, duplicate-person count or employee leaderboard.

## 4. Scope

**In:**

- Shared aggregate definitions/service, agency/admin endpoints, localized reporting
  surfaces, observation-coverage states and only missing non-content event evidence.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Qualified-lead meter, billing and AI score | Definition is the learning outcome |
| Verified sales conversion or channel ROI | No payment or full channel-observation evidence |
| Employee handling-time estimates | Wall-clock intervals are not work time |
| Analytics service dependency, exports, configurable dashboards | The current domain history supports the bounded reports |

## 5. Decisions and blockers

The capture, response attribution and follow-up history prerequisites must land. Product
choices are resolved. Their event timestamps/labels must satisfy the engine measurement
contract; an absent historical fact is shown as unavailable, not inferred.

## 6. Verification bar

- A small deterministic dataset includes manual/Instagram capture, two matters from one
  thread, retries, a reassignment, unknown actor, retrospective response, overdue work,
  close/reopen, optional-field rename and an erased lead. Assert exact numerators,
  denominators, distinct counts and median values from that dataset.
- Date boundaries include `from` and exclude `to`; source changes and reopen/reclose do
  not rewrite historical creation or closure coverage. The current snapshot is labelled
  and does not silently obey the historical date filter.
- Unknown/manual-unanchored/negative response pairs never become zero. Mixed observed and
  self-reported activity stays separate; missing history displays its coverage limit.
- Agency A cannot query agency B. Admin aggregates match the agency's results for identical
  scope and contain no contact/note/message/field values. Erased readable data is absent.
- Render both roles at 390px/fa and 1280px/en with empty, partial-evidence and populated
  states and the underlying aggregate APIs verified. No external analytics call is needed.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Metric definition, evidence coverage or interpretation changes | Engine §2026-10 learning phase, Measurement and interpretation |
| Reports become available | `docs/e2-state.md` What exists / E2-M4 |
| A pilot decision actually defines qualification | `docs/product/mvp.md` §2 / E2-3 / E3-5 and `docs/product/overview.md` glossary |
